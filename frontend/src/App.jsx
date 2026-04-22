import React, { useState } from 'react';
import Chat from './Chat';
import Login from './Login';

function App() {
  const [user, setUser] = useState(null); // { token, username, keyPair }

  if (!user) {
    return <Login onLogin={setUser} />;
  }

  return (
    <div className="app-container fade-in">
      <Chat user={user} onLogout={() => setUser(null)} />
    </div>
  );
}

export default App;
