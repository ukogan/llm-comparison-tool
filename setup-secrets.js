const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const SECRETS_FILE = path.join(__dirname, 'secrets.encrypted');
const EXAMPLE_FILE = path.join(__dirname, 'secrets.example.json');
const ALGORITHM = 'aes-256-gcm';

class SecretsSetup {
    constructor() {
        this.rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
    }

    deriveKey(password, salt) {
        return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
    }

    encrypt(text, password) {
        const salt = crypto.randomBytes(16);
        const key = this.deriveKey(password, salt);
        const iv = crypto.randomBytes(16);
        
        const cipher = crypto.createCipher(ALGORITHM, key);
        cipher.setAAD(salt);
        
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        
        const authTag = cipher.getAuthTag();
        
        return {
            salt: salt.toString('hex'),
            iv: iv.toString('hex'),
            authTag: authTag.toString('hex'),
            encrypted: encrypted
        };
    }

    async question(prompt) {
        return new Promise((resolve) => {
            this.rl.question(prompt, resolve);
        });
    }

    async hiddenInput(prompt) {
        // Fallback to regular input since raw mode isn't available
        return this.question(prompt + ' (input will be visible): ');
    }

    async run() {
        console.log('🔐 LLM Comparison Tool - Secrets Setup');
        console.log('=====================================\n');

        // Check if secrets file already exists
        if (fs.existsSync(SECRETS_FILE)) {
            const overwrite = await this.question('Encrypted secrets file already exists. Overwrite? (y/N): ');
            if (overwrite.toLowerCase() !== 'y') {
                console.log('Setup cancelled.');
                this.rl.close();
                return;
            }
        }

        console.log('This setup will create an encrypted secrets file to store your API keys securely.\n');

        // Get master password
        let password, confirmPassword;
        do {
            password = await this.hiddenInput('Enter master password: ');
            if (password.length < 8) {
                console.log('Password must be at least 8 characters long.');
                continue;
            }
            confirmPassword = await this.hiddenInput('Confirm master password: ');
            if (password !== confirmPassword) {
                console.log('Passwords do not match. Please try again.\n');
            }
        } while (password !== confirmPassword || password.length < 8);

        console.log('\n📝 Enter your API keys (leave blank to skip):');

        // Collect API keys
        const secrets = {};
        
        const openaiKey = await this.question('OpenAI API Key (sk-...): ');
        if (openaiKey.trim()) secrets.openai_api_key = openaiKey.trim();

        const anthropicKey = await this.question('Anthropic API Key (sk-ant-...): ');
        if (anthropicKey.trim()) secrets.anthropic_api_key = anthropicKey.trim();

        const googleKey = await this.question('Google AI API Key: ');
        if (googleKey.trim()) secrets.google_api_key = googleKey.trim();

        if (Object.keys(secrets).length === 0) {
            console.log('No API keys provided. You can run this setup again later.');
            this.rl.close();
            return;
        }

        try {
            // Encrypt and save secrets
            const secretsJson = JSON.stringify(secrets, null, 2);
            const encrypted = this.encrypt(secretsJson, password);
            fs.writeFileSync(SECRETS_FILE, JSON.stringify(encrypted, null, 2));

            console.log('\n✅ Secrets file created successfully!');
            console.log(`📁 Location: ${SECRETS_FILE}`);
            console.log('\n🚀 You can now start the server with: npm start');
            console.log('🌐 Then open: http://localhost:3000');
            
        } catch (error) {
            console.error('\n❌ Error creating secrets file:', error.message);
        }

        this.rl.close();
    }
}

// Run setup if called directly
if (require.main === module) {
    const setup = new SecretsSetup();
    setup.run().catch(console.error);
}

module.exports = SecretsSetup;