import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { Shield, Send, User, Lock } from 'lucide-react';
import { exportPublicKey, importPublicKey, deriveSharedSecret, encryptMessage, decryptMessage } from './crypto';

const Chat = ({ user, onLogout }) => {
  const [socket, setSocket] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [activeChat, setActiveChat] = useState(null); // username of the person
  const [messages, setMessages] = useState({}); // { username: [{ from, text, time }] }
  const [inputText, setInputText] = useState('');
  const [sharedSecrets, setSharedSecrets] = useState({}); // { username: secretKey }
  const messagesEndRef = useRef(null);

  // Initialize socket connection
  useEffect(() => {
    const newSocket = io(`http://${window.location.hostname}:3001`);

    newSocket.on('connect', async () => {
      console.log('Connected to WebSocket server');
      
      try {
        const exportedPubKey = await exportPublicKey(user.keyPair.publicKey);
        newSocket.emit('register', {
          username: user.username,
          publicKey: exportedPubKey
        });
      } catch (err) {
        console.error('Error exporting public key', err);
      }
    });

    newSocket.on('users_list', async (users) => {
      // Filter out self
      const otherUsers = users.filter(u => u.username !== user.username);
      setUsersList(otherUsers);
      
      // Derive shared secrets for any new users
      const newSecrets = { ...sharedSecrets };
      let updated = false;

      for (let u of otherUsers) {
        if (!newSecrets[u.username] && u.publicKey) {
          try {
            const importedKey = await importPublicKey(u.publicKey);
            const secret = await deriveSharedSecret(user.keyPair.privateKey, importedKey);
            newSecrets[u.username] = secret;
            updated = true;
          } catch (err) {
            console.error('Error deriving secret for', u.username, err);
          }
        }
      }

      if (updated) {
        setSharedSecrets(newSecrets);
      }
    });

    setSocket(newSocket);

    return () => newSocket.close();
  }, [user]);

  // Handle incoming messages
  useEffect(() => {
    if (!socket) return;

    const handleReceive = async ({ from, message, iv }) => {
      const secret = sharedSecrets[from];
      if (!secret) {
        console.error('Received message but no shared secret exists for user:', from);
        return;
      }

      const decrypted = await decryptMessage(secret, message, iv);
      
      setMessages(prev => {
        const chatHistory = prev[from] || [];
        return {
          ...prev,
          [from]: [...chatHistory, { from, text: decrypted, time: new Date().toLocaleTimeString() }]
        };
      });
    };

    socket.on('receive_message', handleReceive);

    return () => {
      socket.off('receive_message', handleReceive);
    };
  }, [socket, sharedSecrets]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeChat]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!inputText.trim() || !activeChat || !socket) return;

    const secret = sharedSecrets[activeChat];
    if (!secret) return;

    try {
      const { ciphertext, iv } = await encryptMessage(secret, inputText);

      socket.emit('send_message', {
        to: activeChat,
        message: ciphertext,
        iv: iv
      });

      // Add to own message list natively
      setMessages(prev => {
        const chatHistory = prev[activeChat] || [];
        return {
          ...prev,
          [activeChat]: [...chatHistory, { from: user.username, text: inputText, time: new Date().toLocaleTimeString() }]
        };
      });

      setInputText('');
    } catch (err) {
      console.error('Encryption failed', err);
    }
  };

  const activeMessages = activeChat ? (messages[activeChat] || []) : [];

  return (
    <>
      <div className="sidebar fade-in">
        <div className="sidebar-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div className="user-avatar" style={{ background: '#10b981', width: '32px', height: '32px', fontSize: '0.8rem' }}>
              {user.username.charAt(0).toUpperCase()}
            </div>
            <strong>{user.username}</strong>
          </div>
          <button style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }} onClick={onLogout}>
            Logout
          </button>
        </div>
        <div className="user-list">
          <h3 style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '1rem', letterSpacing: '1px' }}>
            Online Contacts
          </h3>
          {usersList.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1rem' }}>No one is online</div>
          ) : (
            usersList.map((u) => (
              <div 
                key={u.username} 
                className={`user-item ${activeChat === u.username ? 'active' : ''}`}
                onClick={() => setActiveChat(u.username)}
              >
                <div className="user-avatar">{u.username.charAt(0).toUpperCase()}</div>
                <div>
                  <div style={{ fontWeight: '500' }}>{u.username}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--success-color)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                    <Lock size={12} /> E2E Established
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="chat-area fade-in">
        {activeChat ? (
          <>
            <div className="chat-header">
              <div className="user-avatar">{activeChat.charAt(0).toUpperCase()}</div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{activeChat}</h2>
                <div className="security-badge">
                  <Shield size={14} /> End-to-End Encrypted
                </div>
              </div>
            </div>
            
            <div className="messages-container">
              {activeMessages.length === 0 && (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '2rem' }}>
                  Send a message to start the secure conversation
                </div>
              )}
              {activeMessages.map((msg, idx) => {
                const isSentByMe = msg.from === user.username;
                return (
                  <div key={idx} className={`message ${isSentByMe ? 'sent' : 'received'}`}>
                    <div>{msg.text}</div>
                    <div className="message-time">{msg.time}</div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            <form className="input-area" onSubmit={handleSend}>
              <input 
                type="text" 
                className="chat-input" 
                placeholder="Type a secure message..." 
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
              />
              <button type="submit" className="send-btn" disabled={!inputText.trim()}>
                <Send size={20} />
              </button>
            </form>
          </>
        ) : (
          <div className="no-chat-selected">
            <Shield size={64} style={{ color: 'var(--accent-color)', opacity: 0.5 }} />
            <h2>Secure E2EE Chat</h2>
            <p>Select an online contact from the sidebar to begin messaging securely.</p>
          </div>
        )}
      </div>
    </>
  );
};

export default Chat;
