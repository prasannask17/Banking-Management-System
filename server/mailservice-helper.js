import crypto from 'crypto';
import axios from 'axios';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const SALT_LENGTH = 16;
const KEY_LENGTH = 32;
const ITERATIONS = 100000;
const DIGEST = 'sha256';

export async function mailencrypt(data, password) {
    console.log("encrypt : ", data, password);

    const plaintext = typeof data === 'object' ? JSON.stringify(data) : String(data);
    const salt = crypto.randomBytes(SALT_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);

    const key = crypto.pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, DIGEST);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();

    const encryptedPayload = {
        ciphertext: Buffer.from(ciphertext).toString('base64'),
        nonce: iv.toString('base64'),
        tag: tag.toString('base64'),
        salt: salt.toString('base64'),
        algorithm: ALGORITHM,
        iterations: ITERATIONS
    };

    return Buffer.from(JSON.stringify(encryptedPayload)).toString('base64');
}

export async function maildecrypt(encryptedPayload, password) {
    console.log("decrypt : ", data, password);

    try {
        const decryptedJson = JSON.parse(Buffer.from(encryptedPayload, 'base64').toString('utf8'));

        const ciphertext = Buffer.from(decryptedJson.ciphertext, 'base64');
        const iv = Buffer.from(decryptedJson.nonce, 'base64');
        const tag = Buffer.from(decryptedJson.tag, 'base64');
        const salt = Buffer.from(decryptedJson.salt, 'base64');

        const key = crypto.pbkdf2Sync(password, salt, decryptedJson.iterations || ITERATIONS, KEY_LENGTH, DIGEST);

        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(tag);

        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        const plaintext = decrypted.toString('utf8');

        try {
            return JSON.parse(plaintext);
        } catch {
            return plaintext;
        }
    } catch (err) {
        return `Decryption failed: ${err.message}`;
    }
}

export async function buildTransferEmailBody(fromAccountNumber, toAccountNumber, amount, timestamp) {
  const dateStr = new Date(timestamp).toLocaleString('en-IN');

  const body = `Hello,

                Your money transfer was successful.

                Transfer Details:
                -----------------
                From Account : ${fromAccountNumber}
                To Account   : ${toAccountNumber}
                Amount       : ₹${amount}
                Date & Time  : ${dateStr}
                Status       : ✅ Success

                If this transaction was not authorized by you, please contact our support team immediately.

                Regards,
                SecureBank India`;

  return body;
}

export async function createpayload(body,email) {
    console.log("Creating payload with body:", body, "and email:", email);
    console.log(email);
    
  const payload = {
    from : 'bank@gmail.com',
    to: email,
    subject: 'SecureBank India - Money Transfer Successful',
    body: body,
    attachment : null
  };
  return payload;

}

export async function sendemail(payload,email)
{
    const sender_secret = '*1OC)g&u>Tql#Tp:h&c{XVMv#.OtL5Dq';
    const encryptedPayload = await mailencrypt(payload, sender_secret);
    console.log("Encrypted Payload: ", encryptedPayload);
    const headers = {
        'Content-Type': 'application/json',
        'X-CLIENT-SECRET': sender_secret,
        'X-API-KEY': '0898c79d9edee1eaf79e1f97718ea84da47472f70884944ba1641b58ed24796c' // Replace with your actual API key
    };

    const url = `http://10.165.17.159:5000/service/send_email`;

    //console.log(url);

    //console.log(encryptedData);

    const mailpayload = {
        encrypted_data: encryptedPayload,
        //user_email: 'bank@gmail.com'
        user_email: email,
    };
    try {
        const response = await axios.post(url, mailpayload, { headers });
        // console.log(response.data);
        // const decryptedData = maildecrypt(response.data.decrypted_response, sender_secret);
        console.log(`✅ Email sent to ${email}`);
        return true;
    } catch (err) {
        console.error(`❌ Failed to send email to ${email}:`, err.message);
        return false;
    }
}


