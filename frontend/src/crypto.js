// Wrapper around Web Crypto API for End-to-End Encryption

const generateKeyPair = async () => {
    return await window.crypto.subtle.generateKey(
        {
            name: "ECDH",
            namedCurve: "P-384",
        },
        true,
        ["deriveKey", "deriveBits"]
    );
};

const exportPublicKey = async (publicKey) => {
    const exported = await window.crypto.subtle.exportKey("jwk", publicKey);
    return exported;
};

const importPublicKey = async (jwk) => {
    return await window.crypto.subtle.importKey(
        "jwk",
        jwk,
        {
            name: "ECDH",
            namedCurve: "P-384",
        },
        true,
        []
    );
};

const deriveSharedSecret = async (privateKey, publicKey) => {
    return await window.crypto.subtle.deriveKey(
        {
            name: "ECDH",
            public: publicKey,
        },
        privateKey,
        {
            name: "AES-GCM",
            length: 256,
        },
        true,
        ["encrypt", "decrypt"]
    );
};

const encryptMessage = async (sharedSecret, message) => {
    const encoder = new TextEncoder();
    const encodedMessage = encoder.encode(message);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));

    const ciphertext = await window.crypto.subtle.encrypt(
        {
            name: "AES-GCM",
            iv: iv,
        },
        sharedSecret,
        encodedMessage
    );

    return {
        ciphertext: Array.from(new Uint8Array(ciphertext)),
        iv: Array.from(iv)
    };
};

const decryptMessage = async (sharedSecret, ciphertextArray, ivArray) => {
    const ciphertext = new Uint8Array(ciphertextArray);
    const iv = new Uint8Array(ivArray);

    try {
        const decrypted = await window.crypto.subtle.decrypt(
            {
                name: "AES-GCM",
                iv: iv,
            },
            sharedSecret,
            ciphertext
        );

        const decoder = new TextDecoder();
        return decoder.decode(decrypted);
    } catch (error) {
        console.error("Decryption failed", error);
        return "[Decryption Error: Message compromised or incorrect key]";
    }
};

export {
    generateKeyPair,
    exportPublicKey,
    importPublicKey,
    deriveSharedSecret,
    encryptMessage,
    decryptMessage
};
