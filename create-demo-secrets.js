const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SECRETS_FILE = path.join(__dirname, 'secrets.encrypted');
const ALGORITHM = 'aes-256-cbc';

function deriveKey(password, salt) {
    return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
}

function encrypt(text, password) {
    const salt = crypto.randomBytes(16);
    const key = deriveKey(password, salt);
    const iv = crypto.randomBytes(16);
    
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    return {
        salt: salt.toString('hex'),
        iv: iv.toString('hex'),
        encrypted: encrypted
    };
}

// Create demo secrets with placeholder values
const demoSecrets = {
    openai_api_key: "demo-openai-key-placeholder",
    anthropic_api_key: "demo-anthropic-key-placeholder", 
    google_api_key: "demo-google-key-placeholder"
};

const password = "demo123";
const secretsJson = JSON.stringify(demoSecrets, null, 2);
const encrypted = encrypt(secretsJson, password);

fs.writeFileSync(SECRETS_FILE, JSON.stringify(encrypted, null, 2));

console.log('✅ Demo secrets file created!');
console.log('🔑 Demo password: "demo123"');
console.log('📝 Note: These are placeholder API keys - replace with real keys for actual use');
console.log('🚀 You can now start the server with: npm start');