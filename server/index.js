// //modified by prasanna-17/07/25
import express from 'express';
import cors from 'cors';
import { MongoClient, ObjectId } from 'mongodb';
import { encrypt, decrypt } from './cryptoUtil.js';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();
import fetch from 'node-fetch';
// import mail service helper functions
import { mailencrypt, maildecrypt,createpayload,sendemail,buildTransferEmailBody } from './mailservice-helper.js';
// import { TransactionLogger } from './transactionLogger.js';
import { authenticate } from './authMiddleware.js';
//import {logTransaction }from '../src/utils/transactionLogger.ts';
import { signToken } from './jwtUtils.js';
import os from 'os';
// --- API logging helpers ---
const LOG_TARGETS = [
  '/api/fetch-cibil-score',
  '/api/fetch-banks',
  '/api/fetch-branches',
  '/api/fetch-customers',
  '/api/fetch-accounts',
  '/api/fetch-transactions',
  '/api/fetch-loans'
];

const isLogTarget = (path) => LOG_TARGETS.some(p => path.startsWith(p));

function redactObject(obj) {
  try {
    const clone = JSON.parse(JSON.stringify(obj || {}));
    const SENSITIVE = [
      'panNumber', 'pan_card_number', 'aadhaarNumber',
      'authorization', 'x-api-key', 'password', 'token'
    ];
    const mask = (v) => (typeof v === 'string' && v.length > 6)
      ? `${v.slice(0,3)}***${v.slice(-2)}`
      : '***';

    (function walk(o) {
      if (!o || typeof o !== 'object') return;
      for (const k of Object.keys(o)) {
        if (SENSITIVE.includes(k)) {
          o[k] = mask(o[k]);
        } else if (o[k] && typeof o[k] === 'object') {
          walk(o[k]);
        }
      }
    })(clone);

    return clone;
  } catch {
    return {};
  }
}

//mongodb+srv://Kiddo:<db_password>@cluster0.nixegdc.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0
const app = express();
const PORT = 5000;

const MONGODB_URI = 'mongodb://localhost:27017';
// const DB_NAME = 'Banking';
// MongoDB connection
// const MONGODB_URI = 'mongodb+srv://prasannask17:12345@soa.gojpgch.mongodb.net/?retryWrites=true&w=majority&appName=SOA';
const DB_NAME = 'Banking';

let db;

// Connect to MongoDB


async function connectToMongoDB() {
  try {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    db = client.db(DB_NAME);
    console.log(`Connected to MongoDB successfully - Database: ${DB_NAME}`);
    
    // List all collections to verify connection
    const collections = await db.listCollections().toArray();
    console.log('Available collections:', collections.map(c => c.name));
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
// --- API logger middleware (logs only our target /api/fetch-* routes) ---
app.use((req, res, next) => {
  if (!isLogTarget(req.path)) return next();

  const startMs = Date.now();
  const requestId = `REQ-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;

  const meta = {
    requestId,
    method: req.method,
    path: req.path,
    query: redactObject(req.query),
    body: redactObject(req.body),
    ip: req.headers['x-forwarded-for'] || req.ip,
    userAgent: req.get('user-agent'),
    authPresent: Boolean(req.get('authorization')),
    createdAt: new Date()
  };

  res.on('finish', async () => {
    const doc = {
      ...meta,
      statusCode: res.statusCode,
      success: res.statusCode < 400,
      durationMs: Date.now() - startMs
    };
    try {
      await db.collection('apiLogs').insertOne(doc);
    } catch (e) {
      console.error('apiLogs insert error:', e.message);
    }
  });

  next();
});

app.use(express.json());
// app.use((req, res, next) => {
//   // Don't protect health check or public endpoints
//   if (
//     req.path === '/api/health' ||
//     req.path.startsWith('/api/reports/status') ||
//     req.path.startsWith('/api/debug') ||
//     req.method === 'OPTIONS'
//   ) {
//     return next();
//   }

//   // For all other APIs, require RS-256 JWT
//   return authenticate(req, res, next);
// });
app.use((req, res, next) => {
  // Don't protect health check, internal APIs, or public endpoints
  if (
    req.path === '/api/health' ||
    req.path.startsWith('/api/reports/status') ||
    req.path.startsWith('/api/debug') ||
    req.method === 'OPTIONS' ||
    // Add all your internal banking management APIs here
    req.path.startsWith('/api/banks') ||
    req.path.startsWith('/api/branches') ||
    req.path.startsWith('/api/customers') ||
    req.path.startsWith('/api/kyc') ||
    req.path.startsWith('/api/employees') ||
    req.path.startsWith('/api/accounts') ||
    req.path.startsWith('/api/transactions') ||
    req.path.startsWith('/api/loans') ||
    req.path.startsWith('/api/generate-report') ||
    req.path.startsWith('/api/check-withdraw-eligibility') ||
    req.path.startsWith('/api/verify-account') ||
    req.path.startsWith('/api/verify-phone-linked') ||
    // req.path.startsWith('/api/fetch-cibil-score') ||
    req.path.startsWith('/api/verify-pan') ||
    req.path.startsWith('/api/verify-aadhaar') ||
    req.path.startsWith('/api/send-email') ||
    req.path === '/api' ||
    req.path === '/'
  ) {
    return next();
  }

  // Only require authentication for external service APIs
  if (
  req.path.startsWith('/api/fetch-cibil-score') ||
  req.path.startsWith('/api/fetch-banks') ||
    req.path.startsWith('/api/fetch-branches') ||
    req.path.startsWith('/api/fetch-customers') ||
    req.path.startsWith('/api/fetch-accounts') ||
    req.path.startsWith('/api/fetch-transactions') ||
    req.path.startsWith('/api/fetch-loans') 
  ) {
    return authenticate(req, res, next);
  }

  return next();
});
// Allowed MAC addresses (whitelist)
// const ALLOWED_MAC_ADDRESSES = [
//   '00:1A:2B:3C:4D:5E', // Example MAC address 1
//   '14:13:33:72:F2:9F',//my phy address
//   "B4:8C:9D:2D:9A:6F",
//   "00:50:56:c0:00:01",
//   "4a:a9:02:14:57:a5"

// ];

// // Cross-platform MAC address retrieval

// // Get MAC address from system (used for localhost)
// const getLocalMachineMAC = () => {
//   const nets = os.networkInterfaces();
//   for (const name of Object.keys(nets)) {
//     for (const net of nets[name]) {
//       if (!net.internal && net.mac && net.mac !== '00:00:00:00:00:00') {
//         return net.mac.toLowerCase();
//       }
//     }
//   }
//   return null;
// };

// // Cross-platform MAC retrieval for remote IP
// const getMACAddress = async (ip) => {
//   const cleanIP = ip.replace('::ffff:', '');
//   let clientMAC = null;

//   const isWindows = process.platform === 'win32';
//   const isLinux = process.platform === 'linux';
//   const isMac = process.platform === 'darwin';

//   try {
//     if (isWindows) {
//       await execAsync(`ping -n 1 -w 1000 ${cleanIP} >nul 2>&1`);
//       const { stdout } = await execAsync(`arp -a ${cleanIP}`);
//       const macMatch = stdout.match(/([0-9a-fA-F]{2}[-]){5}[0-9a-fA-F]{2}/i);
//       if (macMatch) clientMAC = macMatch[0].replace(/-/g, ':').toLowerCase();
//     } else if (isLinux || isMac) {
//       const pingCmd = isMac ? `ping -c 1 -W 1000 ${cleanIP}` : `ping -c 1 -W 1 ${cleanIP}`;
//       await execAsync(`${pingCmd} > /dev/null 2>&1`);
//       const { stdout } = await execAsync(`arp -n ${cleanIP}`);
//       const macMatch = stdout.match(/([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}/i);
//       if (macMatch) clientMAC = macMatch[0].toLowerCase();
//     }
//   } catch (error) {
//     console.log('MAC retrieval failed:', error.message);
//   }
//   return clientMAC;
// };

// // Firewall middleware
// const macAddressFirewall = async (req, res, next) => {
//   try {
//     const clientIP = req.ip || req.connection.remoteAddress || req.socket.remoteAddress;
//     const cleanIP = clientIP.replace('::ffff:', '');

//     let clientMAC;
//     if (cleanIP === '127.0.0.1' || cleanIP === '::1') {
//       // Localhost request — use actual machine MAC
//       clientMAC = getLocalMachineMAC();
//     } else {
//       // Remote request — use ARP lookup
//       clientMAC = await getMACAddress(clientIP);
//     }

//     console.log(`Request from IP: ${cleanIP}, MAC: ${clientMAC || 'Unknown'}`);

//     if (clientMAC && ALLOWED_MAC_ADDRESSES.map(m => m.toLowerCase()).includes(clientMAC)) {
//       console.log(`✅ Access granted for MAC: ${clientMAC}`);
//       return next();
//     }

//     console.log(`❌ Access denied for IP: ${cleanIP}, MAC: ${clientMAC || 'Unknown'}`);
//     return res.status(403).json({ success: false, message: 'Access denied: Device not authorized' });

//   } catch (error) {
//     console.error('MAC firewall error:', error);
//     return res.status(500).json({ success: false, message: 'Security check failed' });
//   }
// };

// export default macAddressFirewall;
// app.use(macAddressFirewall);
// Root API route

app.get('/api', (req, res) => {
  res.json({
    message: 'Banking Management System API',
    version: '1.0.0',
    endpoints: {
      banks: '/api/banks',
      branches: '/api/branches', 
      customers: '/api/customers',
      kyc: '/api/kyc',
      loans: '/api/loans',
      employees: '/api/employees',
      accounts: '/api/accounts',
      transactions: '/api/transactions',
      reports: '/api/reports',
      health: '/api/health',
      check:'/check',
      transfer:'/transfer',
      settle:'/settle',
      refund:'/refund',
      email:'/api/send-email',
      PanAccount:'/PanAccounts',
      verifyAadhaar: '/api/verify-aadhaar',

      fetchBanks: '/api/fetch-banks',
      fetchCustomers: '/api/fetch-customers',
      fetchAccounts: '/api/fetch-accounts',
      fetchLoans: '/api/fetch-loans',
      fetchBranches: '/api/fetch-branches',
      fetchTransactions: '/api/fetch-transactions',
    }
  });
});

app.post('/api/send-email', async (req, res) => {
  const { type, fromAccount, toAccount, amount, description } = req.body;
  
  // Example dummy logic for testing
  console.log("📨 Email data:", { type, fromAccount, toAccount, amount, description });

  // Simulate successful email sent
  res.status(200).json({ message: 'Email sent successfully!' });
});

  //const jwt = require('jsonwebtoken');

  // Add this route to your backend (replace the existing one)
  // app.post('/api/verify-aadhaar', async (req, res) => {
  //   try {
  //     const { aadhaarNumber, customerData } = req.body;
      
  //     console.log('🔍 Aadhaar verification request:', { aadhaarNumber, customerData });
      
  //     // Basic validation
  //     if (!aadhaarNumber) {
  //       return res.status(400).json({
  //         success: false,
  //         message: 'Aadhaar number is required'
  //       });
  //     }
      
  //     // Clean the aadhaar number (remove spaces)
  //     const cleanAadhaar = aadhaarNumber.replace(/\s/g, '');
      
  //     // Format validation
  //     if (!/^\d{12}$/.test(cleanAadhaar)) {
  //       return res.status(400).json({
  //         success: false,
  //         message: 'Invalid Aadhaar number format'
  //       });
  //     }
      
  //     // 🔐 JWT Configuration for external service
  //     const SECRET_KEY = "HLMVSD1767HJJJBi864VCEHHGC65676P67HUUIYDTSDUVKVU907784567NXU789IP";
  //     const EXTERNAL_URL = "https://j6s1rnmt-5000.inc1.devtunnels.ms/check/aadhaar";
      
  //     // Create unique ID for this verification request
  //     const uniqueID = `VERIFY_${cleanAadhaar}_${Date.now()}`;
      
  //     // 🔐 Encode the unique ID using JWT
  //     const encodedData = jwt.sign({ uniqueID }, SECRET_KEY, { algorithm: 'HS256' });
      
  //     console.log('📡 Sending to external Aadhaar service:', {
  //       uniqueID,
  //       encodedData,
  //       url: EXTERNAL_URL
  //     });
      
  //     // 📡 Call external Aadhaar verification service
  //     const externalResponse = await fetch(EXTERNAL_URL, {
  //       method: 'POST',
  //       headers: {
  //         'Content-Type': 'application/json',
  //       },
  //       body: JSON.stringify({
  //         uniqueID: encodedData
  //       })
  //     });
      
  //     console.log('📡 External service response status:', externalResponse.status);
      
  //     if (!externalResponse.ok) {
  //       throw new Error(`External service error: ${externalResponse.status}`);
  //     }
      
  //     const externalResult = await externalResponse.json();
  //     console.log('📡 External service result:', externalResult);
      
  //     // 🔐 Decode the OTP response if provided
  //     let decodedOTP = null;
  //     if (externalResult.OTP) {
  //       try {
  //         decodedOTP = jwt.verify(externalResult.OTP, SECRET_KEY);
  //         console.log('🔓 Decoded OTP:', decodedOTP);
  //       } catch (jwtError) {
  //         console.error('❌ JWT decode error:', jwtError);
  //       }
  //     }
      
  //     // ✅ Return success response
  //     res.json({
  //       success: true,
  //       verified: true,
  //       message: 'Aadhaar verification successful',
  //       aadhaarNumber: cleanAadhaar,
  //       externalResponse: externalResult,
  //       decodedOTP: decodedOTP
  //     });
      
  //   } catch (error) {
  //     console.error('❌ Aadhaar verification error:', error);
      
  //     // Handle different error types
  //     if (error.message.includes('fetch')) {
  //       return res.status(503).json({
  //         success: false,
  //         message: 'External verification service unavailable'
  //       });
  //     }
      
  //     res.status(500).json({
  //       success: false,
  //       message: 'Internal server error during verification'
  //     });
  //   }
  // });

  app.post('/api/verify-aadhaar', async (req, res) => {
  try {
    console.log('🔍 === AADHAAR VERIFICATION START ===');
    const { aadhaarNumber, customerData } = req.body;
    
    console.log('📥 Received data:', { aadhaarNumber, customerData });
    
    // Basic validation
    if (!aadhaarNumber) {
      console.log('❌ Missing Aadhaar number');
      return res.status(400).json({
        success: false,
        message: 'Aadhaar number is required'
      });
    }
    
    // Clean the aadhaar number
    const cleanAadhaar = aadhaarNumber.replace(/\s/g, '');
    console.log('🧹 Clean Aadhaar:', cleanAadhaar);
    
    // Format validation
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      console.log('❌ Invalid Aadhaar format');
      return res.status(400).json({
        success: false,
        message: 'Invalid Aadhaar number format'
      });
    }
    
    // 🔐 JWT Configuration
    const SECRET_KEY = "HLMVSD1767HJJJBi864VCEHHGC65676P67HUUIYDTSDUVKVU907784567NXU789IP";
    const EXTERNAL_URL = "https://j6s1rnmt-5000.inc1.devtunnels.ms/check/aadhaar";
    
    // Create unique ID
    const uniqueID = `VERIFY_${cleanAadhaar}_${Date.now()}`;
    console.log('🆔 Generated uniqueID:', uniqueID);
    
    // Check if JWT library is available
    let jwt;
    try {
      jwt = await import('jsonwebtoken');
      console.log('✅ JWT library loaded successfully');
    } catch (jwtImportError) {
      console.log('❌ JWT library not found:', jwtImportError.message);
      // Fallback: Return success without external call
      return res.json({
        success: true,
        verified: true,
        message: 'Aadhaar verification successful (local validation)',
        note: 'JWT library not available - install with: npm install jsonwebtoken'
      });
    }
    
    // 🔐 Encode using JWT
    const encodedData = jwt.default ? 
      jwt.default.sign({ uniqueID }, SECRET_KEY, { algorithm: 'HS256' }) :
      jwt.sign({ uniqueID }, SECRET_KEY, { algorithm: 'HS256' });
    
    console.log('🔐 Encoded data:', encodedData);
    
    // 📡 External API call
    console.log('📡 Calling external service:', EXTERNAL_URL);
    
    const externalResponse = await fetch(EXTERNAL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        uniqueID: encodedData
      })
    });
    
    console.log('📡 External response status:', externalResponse.status);
    
      if (!externalResponse.ok) {
      console.log('❌ External service error:', externalResponse.status);
      
      let errorMessage = 'Aadhaar verification service is currently unavailable.';
      let errorCode = 'SERVICE_UNAVAILABLE';
      
      if (externalResponse.status === 429) {
        errorMessage = 'Too many requests. Please try again after some time.';
        errorCode = 'RATE_LIMIT_EXCEEDED';
      } else if (externalResponse.status >= 500) {
        errorMessage = 'External verification service is experiencing issues. Please try again later.';
        errorCode = 'SERVER_ERROR';
      } else if (externalResponse.status === 404) {
        errorMessage = 'Verification service endpoint not found.';
        errorCode = 'SERVICE_NOT_FOUND';
      }
      
      return res.status(503).json({
        success: false,
        verified: false,
        message: errorMessage,
        error: errorCode,
        statusCode: externalResponse.status
      });
    }
    
    const externalResult = await externalResponse.json();
    console.log('📡 External result:', externalResult);
    
    // ✅ Success response
    console.log('✅ === VERIFICATION COMPLETE ===');
    res.json({
      success: true,
      verified: true,
      message: 'Aadhaar verification successful',
      aadhaarNumber: cleanAadhaar,
      externalResponse: externalResult
    });
    
  } catch (error) {
    console.error('❌ Aadhaar verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during verification'
    });
  }
});

app.post('/PanAccounts', async (req, res) => {
  try {
    const { pan } = req.body;

    if (!pan) {
      return res.status(400).json({ valid: false, error: '❌ PAN is required.' });
    }

    // Step 1: Find customer from KYC by PAN
    const kycRecord = await db.collection('kyc').findOne({ panNumber: pan });

    if (!kycRecord) {
      return res.status(404).json({ valid: false, error: '❌ No customer found with this PAN.' });
    }

    const customerId = kycRecord.customerId?.toString();
    if (!customerId) {
      return res.status(404).json({ valid: false, error: '❌ Customer ID not found for this PAN.' });
    }

    // Step 2: Get all accounts for this customer
    const accounts = await db.collection('accounts').find({ customerId }).toArray();
    if (accounts.length === 0) {
      return res.status(404).json({ valid: false, error: '❌ No accounts found for this customer.' });
    }

    const accountNumbers = accounts.map(acc => acc.accountNumber.toString());

    // Step 3: Find all transactions for these accounts
    const transactions = await db.collection('transferLogs').find({
      $or: [
        { from: { $in: accountNumbers } },
        { to: { $in: accountNumbers } }
      ]
    }).toArray();

    // Step 4: Prepare and send response
    const responseData = {
      pan,
      customerId,
      accounts: accountNumbers,
      transactionCount: transactions.length,
      transactions
    };

    res.json({ valid: true, data: responseData });

  } catch (err) {
    console.error('❌ PAN account check error:', err.message);
    res.status(500).json({ valid: false, error: '❌ Internal server error while checking PAN accounts.' });
  }
});


app.post('/check', async (req, res) => {
  try {
    const { payload } = req.body;

    // ✅ Validate encrypted payload format
    if (!payload || !payload.content || !payload.iv || !payload.tag) {
      const encrypted = encrypt({ valid: false, error: '❌ Invalid encrypted request format.' });
      return res.status(400).json(encrypted);
    }

    // ✅ Decrypt the payload
    let decrypted;
    try {
      decrypted = decrypt(payload);
    } catch (decryptionError) {
      const encrypted = encrypt({ valid: false, error: '❌ Failed to decrypt payload.' });
      return res.status(400).json(encrypted);
    }

    const { accountNumber } = decrypted;

    if (!accountNumber) {
      const encrypted = encrypt({ valid: false, error: '❌ Account number is required.' });
      return res.status(400).json(encrypted);
    }

    // 🔍 Step 2: Find account by accountNumber
    const account = await db.collection('accounts').findOne({ accountNumber });

    if (!account) {
      const encrypted = encrypt({ valid: false, error: '❌ Bank account not found.' });
      return res.status(404).json(encrypted);
    }

    // 🔍 Step 3: Fetch bank details using bankId
    let bank;
    try {
      bank = await db.collection('banks').findOne({ _id: new ObjectId(account.bankId) });
    } catch (err) {
      const encrypted = encrypt({ valid: false, error: '❌ Invalid bank ID.' });
      return res.status(400).json(encrypted);
    }

    if (!bank) {
      const encrypted = encrypt({ valid: false, error: '❌ Bank information not found.' });
      return res.status(404).json(encrypted);
    }

    // ✅ Step 4: Return encrypted response
    const encrypted = encrypt({
      valid: true,
      account: {
        accountNumber: account.accountNumber,
        accountHolderName: account.accountHolderName,
        balance: account.balance,
        bankName: bank.name || 'Unknown',
        ifsc: bank.ifsc || 'N/A',
      }
    });

    res.json(encrypted);

  } catch (err) {
    console.error('❌ Bank check error:', err.message);
    const encrypted = encrypt({ valid: false, error: '❌ Internal server error while checking account.' });
    res.status(500).json(encrypted);
  }
});


//transfer
app.post('/transfer', async (req, res) => {
  try {
    const decrypted = decrypt(req.body); // already an object
    const { fromAccountNumber, toAccountNumber, amount } = decrypted;

    if (!fromAccountNumber || !toAccountNumber || !amount) {
      const encryptedResponse = encrypt({
        status: 'failed',
        message: 'Missing required fields.'
      });
      return res.status(400).json(encryptedResponse);
    }

    const fromAccount = await db.collection('accounts').findOne({ accountNumber: fromAccountNumber });
    const toAccount = await db.collection('accounts').findOne({ accountNumber: toAccountNumber });

    if (!fromAccount || !toAccount) {
      const encryptedResponse = encrypt({
        status: 'failed',
        message: 'Invalid account(s).'
      });
      return res.status(404).json(encryptedResponse);
    }

    if (fromAccount.balance < amount) {
      const encryptedResponse = encrypt({
        status: 'failed',
        message: 'Insufficient balance.'
      });
      return res.status(400).json(encryptedResponse);
    }

    await db.collection('accounts').updateOne(
      { accountNumber: fromAccountNumber },
      { $inc: { balance: -amount } }
    );

    await db.collection('accounts').updateOne(
      { accountNumber: toAccountNumber },
      { $inc: { balance: amount } }
    );

        // ✅ Log the transaction here
// ✅ Log the transaction here
await db.collection('transferLogs').insertOne({
  type: 'TRANSFER',
  from: fromAccountNumber,
  to: toAccountNumber,
  amount,
  status: 'success',
  timestamp: new Date()
});

    // Step 1: Build email body
//const emailBody = await buildTransferEmailBody(fromAccountNumber, toAccountNumber, amount, new Date());
// Step 1: Build email body
const emailBody = await buildTransferEmailBody(
  fromAccountNumber,
  toAccountNumber,
  amount,
  new Date()
);
console.log("📧 Email body:", emailBody);

// Step 2: Get sender's email
const senderEmail = fromAccount.email;

// Step 3: Create payload for sender
const payload = await createpayload(emailBody, senderEmail);
console.log("📦 Email payload:", payload);

// Step 4: Send email to sender only
await sendemail(payload, senderEmail);

// Step 5: Send encrypted success response
const encryptedResponse = encrypt({
  status: 'success',
  message: 'Funds transferred successfully.',
  transactionId: `BANKTXN-${Date.now()}`
});
return res.json(encryptedResponse);
  } catch (err) {
    console.error('❌ Transfer error:', err);
    const encryptedError = encrypt({
      status: 'failed',
      message: 'Internal server error'
    });
    return res.status(500).json(encryptedError);
  }
});





app.post('/settle', async (req, res) => {
  try {
    const encryptedPayload = req.body;

    // ✅ Decrypt payload (already returns object, no need to parse again)
    const { fromAccountNumber, toAccountNumber, amount } = decrypt(encryptedPayload);

    if (!fromAccountNumber || !toAccountNumber || !amount) {
      const encryptedRes = encrypt({
        status: 'failed',
        message: 'Missing required fields.'
      });
      return res.status(400).json(encryptedRes);
    }

    const fromAccount = await db.collection('accounts').findOne({ accountNumber: fromAccountNumber });
    const toAccount = await db.collection('accounts').findOne({ accountNumber: toAccountNumber });

    if (!fromAccount || !toAccount) {
      const encryptedRes = encrypt({
        status: 'failed',
        message: 'Invalid account(s).'
      });
      return res.status(404).json(encryptedRes);
    }

    if (fromAccount.balance < amount) {
      const encryptedRes = encrypt({
        status: 'failed',
        message: 'Insufficient balance.'
      });
      return res.status(400).json(encryptedRes);
    }

    await db.collection('accounts').updateOne(
      { accountNumber: fromAccountNumber },
      { $inc: { balance: -amount } }
    );

    await db.collection('accounts').updateOne(
      { accountNumber: toAccountNumber },
      { $inc: { balance: amount } }
    );

    // ✅ Log the transaction here
    await db.collection('transferLogs').insertOne({
      type: 'SETTLE',
      from: fromAccountNumber,
      to: toAccountNumber,
      amount,
      status: 'success',
      timestamp: new Date()
    });

    const encryptedRes = encrypt({
      status: 'success',
      message: '✅ Amount settled to merchant successfully.',
      transactionId: `BANKTXN-${Date.now()}`
    });

    return res.json(encryptedRes);

  } catch (err) {
    console.error('❌ Settle error:', err);

    const encryptedRes = encrypt({
      status: 'failed',
      message: 'Internal server error during settle'
    });
    return res.status(500).json(encryptedRes);
  }
});

//refund

app.post('/refund', async (req, res) => {
  try {
    const encryptedPayload = req.body;

    // ✅ Decrypt payload (already returns object, no need to parse again)
    const { fromAccountNumber, toAccountNumber, amount } = decrypt(encryptedPayload);

    if (!fromAccountNumber || !toAccountNumber || !amount) {
      const encryptedRes = encrypt({
        status: 'failed',
        message: 'Missing required fields.'
      });
      return res.status(400).json(encryptedRes);
    }

    const fromAccount = await db.collection('accounts').findOne({ accountNumber: fromAccountNumber });
    const toAccount = await db.collection('accounts').findOne({ accountNumber: toAccountNumber });

    if (!fromAccount || !toAccount) {
      const encryptedRes = encrypt({
        status: 'failed',
        message: 'Invalid account(s).'
      });
      return res.status(404).json(encryptedRes);
    }

    if (fromAccount.balance < amount) {
      const encryptedRes = encrypt({
        status: 'failed',
        message: 'Insufficient balance.'
      });
      return res.status(400).json(encryptedRes);
    }

    await db.collection('accounts').updateOne(
      { accountNumber: fromAccountNumber },
      { $inc: { balance: -amount } }
    );

    await db.collection('accounts').updateOne(
      { accountNumber: toAccountNumber },
      { $inc: { balance: amount } }
    );

    // ✅ Log the transaction here
      await db.collection('transferLogs').insertOne({
      type: 'REFUND',
      from: fromAccountNumber,
      to: toAccountNumber,
      amount,
      status: 'success'
    });

    const encryptedRes = encrypt({
      status: 'success',
      message: '❌ Amount refunded to payer successfully.',
      transactionId: `BANKTXN-${Date.now()}`
    });

    return res.json(encryptedRes);

  } catch (err) {
    console.error('❌ Settle error:', err);

    const encryptedRes = encrypt({
      status: 'failed',
      message: 'Internal server error during settle'
    });
    return res.status(500).json(encryptedRes);
  }
});

// GET /transfer-logs?accountNumber=12345
app.get('/transfer-logs', async (req, res) => {
  try {
    const { accountNumber } = req.query;

    if (!accountNumber) {
      return res.status(400).json({ error: 'Account number is required' });
    }

    // Find logs where the account was either sender or receiver
    const logs = await db.collection('transferLogs').find({
      $or: [
        { from: accountNumber },
        { to: accountNumber }
      ]
    }).toArray();

    res.json({ logs });
  } catch (err) {
    console.error('Error fetching logs:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    database: db ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// Helper function to convert MongoDB _id to id
const transformDocument = (doc) => {
  if (doc) {
    const { _id, ...rest } = doc;
    return { id: _id.toString(), ...rest };
  }
  return doc;
};

// Banks API Routes
app.get('/api/banks', async (req, res) => {
  try {
    const banks = await db.collection('banks').find({}).toArray();
    res.json(banks.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get('/api/fetch-banks', async (req, res) => {
  try {
    const banks = await db.collection('banks').find({}).toArray();
    res.json(banks.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.post('/api/banks', async (req, res) => {
  try {
    const bankData = {
      ...req.body,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('banks').insertOne(bankData);
    const newBank = await db.collection('banks').findOne({ _id: result.insertedId });
    res.status(201).json(transformDocument(newBank));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/banks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;
    delete updateData.createdAt;
    
    await db.collection('banks').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    const updatedBank = await db.collection('banks').findOne({ _id: new ObjectId(id) });
    res.json(transformDocument(updatedBank));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/banks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Delete related branches and employees
    await db.collection('branches').deleteMany({ bankId: id });
    await db.collection('employees').deleteMany({ bankId: id });
    
    await db.collection('banks').deleteOne({ _id: new ObjectId(id) });
    res.json({ message: 'Bank deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Branches API Routes
app.get('/api/branches', async (req, res) => {
  try {
    const branches = await db.collection('branches').find({}).toArray();
    res.json(branches.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get('/api/fetch-branches', async (req, res) => {
  try {
    const branches = await db.collection('branches').find({}).toArray();
    res.json(branches.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.post('/api/branches', async (req, res) => {
  try {
    const branchData = {
      ...req.body,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('branches').insertOne(branchData);
    const newBranch = await db.collection('branches').findOne({ _id: result.insertedId });
    res.status(201).json(transformDocument(newBranch));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/branches/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;
    delete updateData.createdAt;
    
    await db.collection('branches').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    const updatedBranch = await db.collection('branches').findOne({ _id: new ObjectId(id) });
    res.json(transformDocument(updatedBranch));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/branches/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Delete related employees
    await db.collection('employees').deleteMany({ branchId: id });
    
    await db.collection('branches').deleteOne({ _id: new ObjectId(id) });
    res.json({ message: 'Branch deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Customers API Routes
app.get('/api/customers', async (req, res) => {
  try {
    const customers = await db.collection('customers').find({}).toArray();
    res.json(customers.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get('/api/fetch-customers', async (req, res) => {
  try {
    const customers = await db.collection('customers').find({}).toArray();
    res.json(customers.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.post('/api/customers', async (req, res) => {
  try {
    const customerData = {
      ...req.body,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('customers').insertOne(customerData);
    const newCustomer = await db.collection('customers').findOne({ _id: result.insertedId });
    res.status(201).json(transformDocument(newCustomer));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/customers/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;
    delete updateData.createdAt;
    
    await db.collection('customers').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    const updatedCustomer = await db.collection('customers').findOne({ _id: new ObjectId(id) });
    res.json(transformDocument(updatedCustomer));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/customers/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Delete related KYC records
    await db.collection('kyc').deleteMany({ customerId: id });
    
    await db.collection('customers').deleteOne({ _id: new ObjectId(id) });
    res.json({ message: 'Customer deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
// KYC API Routes
app.get('/api/kyc', async (req, res) => {
  try {
    const kycRecords = await db.collection('kyc').find({}).toArray();
    res.json(kycRecords.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/kyc', async (req, res) => {
  try {
    const kycData = {
      ...req.body,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('kyc').insertOne(kycData);
    const newKYC = await db.collection('kyc').findOne({ _id: result.insertedId });
    res.status(201).json(transformDocument(newKYC));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/kyc/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;
    delete updateData.createdAt;
    
    await db.collection('kyc').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    const updatedKYC = await db.collection('kyc').findOne({ _id: new ObjectId(id) });
    res.json(transformDocument(updatedKYC));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/kyc/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.collection('kyc').deleteOne({ _id: new ObjectId(id) });
    res.json({ message: 'KYC record deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Employees API Routes
app.get('/api/employees', async (req, res) => {
  try {
    const employees = await db.collection('employees').find({}).toArray();
    res.json(employees.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/employees', async (req, res) => {
  try {
    const employeeData = {
      ...req.body,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('employees').insertOne(employeeData);
    const newEmployee = await db.collection('employees').findOne({ _id: result.insertedId });
    res.status(201).json(transformDocument(newEmployee));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/employees/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;
    delete updateData.createdAt;
    
    await db.collection('employees').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    const updatedEmployee = await db.collection('employees').findOne({ _id: new ObjectId(id) });
    res.json(transformDocument(updatedEmployee));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/employees/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.collection('employees').deleteOne({ _id: new ObjectId(id) });
    res.json({ message: 'Employee deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Accounts API Routes
app.get('/api/accounts', async (req, res) => {
  try {
    const accounts = await db.collection('accounts').find({}).toArray();
    res.json(accounts.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get('/api/fetch-accounts', async (req, res) => {
  try {
    const accounts = await db.collection('accounts').find({}).toArray();
    res.json(accounts.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.post('/api/accounts', async (req, res) => {
  try {
    const accountData = {
      ...req.body,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('accounts').insertOne(accountData);
    const newAccount = await db.collection('accounts').findOne({ _id: result.insertedId });
    res.status(201).json(transformDocument(newAccount));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/accounts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;
    delete updateData.createdAt;
    
    await db.collection('accounts').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    const updatedAccount = await db.collection('accounts').findOne({ _id: new ObjectId(id) });
    res.json(transformDocument(updatedAccount));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/accounts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Delete related transactions
    await db.collection('transactions').deleteMany({ accountId: id });
    
    await db.collection('accounts').deleteOne({ _id: new ObjectId(id) });
    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Transactions API Routes
app.get('/api/transactions', async (req, res) => {
  try {
    const transactions = await db.collection('transactions').find({}).toArray();
    res.json(transactions.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get('/api/fetch-transactions', async (req, res) => {
  try {
    const transactions = await db.collection('transactions').find({}).toArray();
    res.json(transactions.map(transformDocument));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.post('/api/transactions', async (req, res) => {
  try {
    const transactionData = {
      ...req.body,
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('transactions').insertOne(transactionData);
    const newTransaction = await db.collection('transactions').findOne({ _id: result.insertedId });
    res.status(201).json(transformDocument(newTransaction));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/transactions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;
    delete updateData.createdAt;
    
    await db.collection('transactions').updateOne(
      { _id: new ObjectId(id) },
      { $set: updateData }
    );
    
    const updatedTransaction = await db.collection('transactions').findOne({ _id: new ObjectId(id) });
    res.json(transformDocument(updatedTransaction));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/transactions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await db.collection('transactions').deleteOne({ _id: new ObjectId(id) });
    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Check Withdrawal Eligibility API
app.post('/api/check-withdraw-eligibility', async (req, res) => {
  try {
    const { customerId, amount } = req.body;
    
    // Get customer accounts
    const accounts = await db.collection('accounts').find({ customerId }).toArray();
    
    if (accounts.length === 0) {
      return res.json({
        eligible: false,
        message: 'No accounts found for this customer'
      });
    }
    
    // Calculate total balance across all accounts
    const totalBalance = accounts.reduce((sum, account) => sum + account.balance, 0);
    
    if (totalBalance >= amount) {
      res.json({
        eligible: true,
        message: `Sufficient balance available. Total balance: ₹${totalBalance.toLocaleString()}`
      });
    } else {
      res.json({
        eligible: false,
        message: `Insufficient balance. Available: ₹${totalBalance.toLocaleString()}, Requested: ₹${amount.toLocaleString()}`
      });
    }
  } catch (error) {
    res.status(500).json({
      eligible: false,
      message: 'Error checking withdrawal eligibility'
    });
  }
});

// Generate Report API
app.post('/api/generate-report', async (req, res) => {
  try {
    const { reportType, period, filters } = req.body;
    
    let data = [];
    let filename = `${reportType}_${period}_report.csv`;
    
    // Calculate date range based on period
    const now = new Date();
    let startDate = new Date();
    
    switch (period) {
      case 'daily':
        startDate.setDate(now.getDate() - 1);
        break;
      case 'weekly':
        startDate.setDate(now.getDate() - 7);
        break;
      case 'monthly':
        startDate.setMonth(now.getMonth() - 1);
        break;
      case 'quarterly':
        startDate.setMonth(now.getMonth() - 3);
        break;
      case 'halfyearly':
        startDate.setMonth(now.getMonth() - 6);
        break;
      case 'annually':
        startDate.setFullYear(now.getFullYear() - 1);
        break;
    }
    
    // Use custom date range if provided
    if (filters.startDate && filters.endDate) {
      startDate = new Date(filters.startDate);
      now.setTime(new Date(filters.endDate).getTime());
    }
    
    // Generate report based on type
    switch (reportType) {
      case 'customer':
        const customers = await db.collection('customers').find({
          createdAt: { $gte: startDate.toISOString(), $lte: now.toISOString() }
        }).toArray();
        
        data = customers.map(customer => ({
          'Customer ID': customer._id.toString(),
          'First Name': customer.firstName,
          'Last Name': customer.lastName,
          'Email': customer.email,
          'Phone': customer.phone,
          'PAN Number': customer.panNumber,
          'Annual Income': customer.annualIncome || 0,
          'Date of Birth': customer.dateOfBirth,
          'Address': customer.address,
          'Created Date': customer.createdAt
        }));
        break;
        
      case 'bank':
        const banks = await db.collection('banks').find({
          createdAt: { $gte: startDate.toISOString(), $lte: now.toISOString() }
        }).toArray();
        
        data = banks.map(bank => ({
          'Bank ID': bank._id.toString(),
          'Bank Name': bank.name,
          'Bank Code': bank.code,
          'Address': bank.address,
          'Phone': bank.phone,
          'Email': bank.email,
          'Established Date': bank.establishedDate,
          'Created Date': bank.createdAt
        }));
        break;
        
      case 'branch':
        let branchQuery = {
          createdAt: { $gte: startDate.toISOString(), $lte: now.toISOString() }
        };
        
        if (filters.bankId) {
          branchQuery.bankId = filters.bankId;
        }
        
        const branches = await db.collection('branches').find(branchQuery).toArray();
        const banksMap = {};
        const allBanks = await db.collection('banks').find({}).toArray();
        allBanks.forEach(bank => {
          banksMap[bank._id.toString()] = bank.name;
        });
        
        data = branches.map(branch => ({
          'Branch ID': branch._id.toString(),
          'Branch Name': branch.name,
          'Branch Code': branch.code,
          'Bank Name': banksMap[branch.bankId] || 'Unknown',
          'Address': branch.address,
          'Phone': branch.phone,
          'Email': branch.email,
          'Manager': branch.manager,
          'Created Date': branch.createdAt
        }));
        break;
    }
    
    // Convert to CSV
    if (data.length === 0) {
      return res.status(404).json({ error: 'No data found for the specified criteria' });
    }
    
    const headers = Object.keys(data[0]);
    const csvContent = [
      headers.join(','),
      ...data.map(row => headers.map(header => `"${row[header] || ''}"`).join(','))
    ].join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
    
  } catch (error) {
    console.error('Error generating report:', error);
    res.status(500).json({ error: 'Error generating report' });
  }
});

// Report request endpoint (for external system integration)
app.post('/api/reports/request', async (req, res) => {
  try {
    const {
      reportType,
      period,
      filters,
      requestedBy,
      requestId,
      timestamp,
      bankingSystemUrl
    } = req.body;

    // Validate required fields
    if (!reportType || !period) {
      return res.status(400).json({
        error: 'Missing required fields: reportType and period are required'
      });
    }

    // Calculate date range for transaction data
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date();
    
    // Use custom date range if provided, otherwise calculate based on period
    if (filters?.startDate && filters?.endDate) {
      startDate = new Date(filters.startDate);
      endDate = new Date(filters.endDate);
    } else {
      // Calculate date range based on period
      switch (period) {
        case 'daily':
          startDate.setDate(now.getDate() - 1);
          break;
        case 'weekly':
          startDate.setDate(now.getDate() - 7);
          break;
        case 'monthly':
          startDate.setMonth(now.getMonth() - 1);
          break;
        case 'quarterly':
          startDate.setMonth(now.getMonth() - 3);
          break;
        case 'halfyearly':
          startDate.setMonth(now.getMonth() - 6);
          break;
        case 'annually':
          startDate.setFullYear(now.getFullYear() - 1);
          break;
        default:
          startDate.setMonth(now.getMonth() - 1); // Default to monthly
      }
      endDate = now;
    }

    // Fetch transaction data for the specified period
    console.log(`Fetching transactions from ${startDate.toISOString()} to ${endDate.toISOString()}`);
    
    const transactionQuery = {
      createdAt: {
        $gte: startDate.toISOString(),
        $lte: endDate.toISOString()
      }
    };

    const transactions = await db.collection('transactions').find(transactionQuery).toArray();
    console.log(`Found ${transactions.length} transactions in date range`);

    // Calculate transaction summary
    const transactionSummary = {
      totalTransactions: transactions.length,
      totalAmount: transactions.reduce((sum, txn) => sum + txn.amount, 0),
      depositCount: transactions.filter(t => t.type === 'deposit' || t.type === 'transfer_in').length,
      withdrawalCount: transactions.filter(t => t.type === 'withdraw' || t.type === 'transfer_out').length,
      totalDeposits: transactions
        .filter(t => t.type === 'deposit' || t.type === 'transfer_in')
        .reduce((sum, txn) => sum + txn.amount, 0),
      totalWithdrawals: transactions
        .filter(t => t.type === 'withdraw' || t.type === 'transfer_out')
        .reduce((sum, txn) => sum + txn.amount, 0),
      dateRange: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString()
      }
    };

    // Get additional data based on report type
    let additionalData = {};
    
    if (reportType === 'customer') {
      const customers = await db.collection('customers').find({}).toArray();
      const accounts = await db.collection('accounts').find({}).toArray();
      
      additionalData = {
        totalCustomers: customers.length,
        totalAccounts: accounts.length,
        activeAccounts: accounts.filter(acc => acc.status === 'active').length,
        totalAccountBalance: accounts.reduce((sum, acc) => sum + acc.balance, 0)
      };
    } else if (reportType === 'bank') {
      const banks = await db.collection('banks').find({}).toArray();
      const branches = await db.collection('branches').find({}).toArray();
      
      additionalData = {
        totalBanks: banks.length,
        totalBranches: branches.length,
        banksWithBranches: banks.map(bank => ({
          bankId: bank._id.toString(),
          bankName: bank.name,
          branchCount: branches.filter(b => b.bankId === bank._id.toString()).length
        }))
      };
    } else if (reportType === 'branch') {
      const branches = await db.collection('branches').find(
        filters?.bankId ? { bankId: filters.bankId } : {}
      ).toArray();
      
      additionalData = {
        totalBranches: branches.length,
        branchDetails: branches.map(branch => ({
          branchId: branch._id.toString(),
          branchName: branch.name,
          bankId: branch.bankId
        }))
      };
    }
    // Store the report request in MongoDB
    const reportRequestData = {
      requestId: requestId || `REQ_${Date.now()}`,
      reportType,
      period,
      filters: filters || {},
      transactionSummary,
      additionalData,
      requestedBy: requestedBy || 'admin',
      timestamp: timestamp || new Date().toISOString(),
      bankingSystemUrl: bankingSystemUrl || 'http://localhost:5000/api',
      status: 'pending',
      createdAt: new Date().toISOString(),
      estimatedCompletionTime: getEstimatedCompletionTime(period),
      priority: getPriority(period),
      dataFetched: {
        transactionCount: transactions.length,
        dateRange: transactionSummary.dateRange,
        fetchedAt: new Date().toISOString()
      }
    };

    // Insert into MongoDB Reports collection
    console.log('Attempting to save report to MongoDB...');
    console.log('Database name:', db.databaseName);
    console.log('Report data:', reportRequestData);
    
    const result = await db.collection('reports').insertOne(reportRequestData);
    console.log('MongoDB insert result:', result);
    
    const savedReport = await db.collection('reports').findOne({ _id: result.insertedId });
    console.log('Saved report retrieved:', savedReport);
    
    const response = {
      success: true,
      requestId: savedReport.requestId,
      status: savedReport.status,
      estimatedCompletionTime: savedReport.estimatedCompletionTime,
      message: 'Report request saved and queued for processing',
      reportType,
      period,
      filters,
      mongoId: savedReport._id.toString(),
      createdAt: savedReport.createdAt,
      transactionSummary: savedReport.transactionSummary,
      additionalData: savedReport.additionalData
    };

    console.log('Report request saved to MongoDB:', savedReport);
    res.status(202).json(response);

  } catch (error) {
    console.error('Error processing report request:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      error: 'Internal server error while processing report request',
      message: error.message
    });
  }
});

// Helper functions for report processing
function getEstimatedCompletionTime(period) {
  const timeMap = {
    'daily': '2 minutes',
    'weekly': '5 minutes', 
    'monthly': '10 minutes',
    'quarterly': '15 minutes',
    'halfyearly': '20 minutes',
    'annually': '30 minutes'
  };
  return timeMap[period] || '10 minutes';
}

function getPriority(period) {
  const priorityMap = {
    'daily': 'high',
    'weekly': 'high',
    'monthly': 'medium',
    'quarterly': 'medium', 
    'halfyearly': 'low',
    'annually': 'low'
  };
  return priorityMap[period] || 'medium';
}
// Report status endpoint
app.get('/api/reports/status/:requestId', async (req, res) => {
  try {
    const { requestId } = req.params;
    
    // Check MongoDB for the actual report status
    const report = await db.collection('reports').findOne({ requestId });
    
    if (!report) {
      return res.status(404).json({
        error: 'Report not found',
        requestId
      });
    }

    const status = {
      requestId: report.requestId,
      status: report.status,
      reportType: report.reportType,
      period: report.period,
      progress: report.status === 'completed' ? 100 : report.status === 'processing' ? 50 : 0,
      downloadUrl: report.status === 'completed' ? `http://localhost:5000/api/reports/download/${requestId}` : null,
      createdAt: report.createdAt,
      estimatedCompletionTime: report.estimatedCompletionTime,
      recordCount: report.recordCount || null,
      fileSize: report.fileSize || null,
      mongoId: report._id.toString()
    };

    res.json(status);
  } catch (error) {
    console.error('Error checking report status:', error);
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/loans', async (req, res) => {
  try {
    const loan = {
      ...req.body,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    const result = await db.collection('loans').insertOne(loan);
    res.status(201).json({ id: result.insertedId, ...loan });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get all loan applications
app.get('/api/loans', async (req, res) => {
  const { customerId } = req.query;

  try {
    const query = customerId ? { customerId } : {}; // filter if customerId provided
    const loans = await db.collection('loans').find(query).toArray();
    res.status(200).json(loans);
  } catch (error) {
    console.error("Error fetching loan applications:", error);
    res.status(500).json({ error: 'Failed to fetch loans' });
  }
});
// Get all loan applications
app.get('/api/fetch-loans', async (req, res) => {
  const { customerId } = req.query;

  try {
    const query = customerId ? { customerId } : {}; // filter if customerId provided
    const loans = await db.collection('loans').find(query).toArray();
    res.status(200).json(loans);
  } catch (error) {
    console.error("Error fetching loan applications:", error);
    res.status(500).json({ error: 'Failed to fetch loans' });
  }
});


// Update loan status
app.put('/api/loans/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    await db.collection('loans').updateOne({ _id: new ObjectId(id) }, { $set: { status } });
    res.json({ message: 'Loan status updated' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
// PUT /api/loans/:id/status
app.put('/api/loans/:id/status', async (req, res) => {
  try {
    const { status, processedBy, remarks } = req.body;
    const { id } = req.params;

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    const result = await db.collection('loans').updateOne(
      { id: id },
      { $set: { status, processedBy, remarks, decisionDate: new Date() } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: 'Loan application not found' });
    }

    res.json({ success: true, message: `Loan ${status} successfully` });
  } catch (err) {
    console.error('Error updating loan status:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all report requests
app.get('/api/reports', async (req, res) => {
  try {
    console.log('Fetching all reports from database:', db.databaseName);
    const reports = await db.collection('reports').find({}).sort({ createdAt: -1 }).toArray();
    console.log(`Found ${reports.length} reports in collection`);
    res.json(reports.map(transformDocument));
  } catch (error) {
    console.error('Error fetching reports:', error);
    res.status(500).json({ error: error.message });
  }
});

// Debug endpoint to check database and collections
app.get('/api/debug/database', async (req, res) => {
  try {
    const dbStats = await db.stats();
    const collections = await db.listCollections().toArray();
    const reportsCount = await db.collection('reports').countDocuments();
    
    res.json({
      databaseName: db.databaseName,
      collections: collections.map(c => c.name),
      reportsCollectionCount: reportsCount,
      dbStats: {
        collections: dbStats.collections,
        objects: dbStats.objects,
        dataSize: dbStats.dataSize
      }
    });
  } catch (error) {
    console.error('Error getting database debug info:', error);
    res.status(500).json({ error: error.message });
  }
});

  app.post('/api/fetch-cibil-score', async (req, res) => {
  try {
    const { panNumber } = req.body;

    console.log("🔑 Using SECRET_API_KEY from env:", process.env.SECRET_API_KEY ? "Loaded" : "Missing");

    const response = await fetch('http://10.87.133.21:8005/calculate-cibil-score/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': req.headers.authorization, // forward Bearer from client
        'x-api-key': process.env.SECRET_API_KEY // <-- inject secret key from .env
      },
      body: JSON.stringify({ pan_card_number: panNumber })
    });

    const data = await response.json();
    res.json(data);

  } catch (error) {
    console.error('Error calling CIBIL API:', error);
    res.status(500).json({ error: 'Error fetching CIBIL score', details: error.message });
  }
});

  app.post('/api/verify-account', async (req, res) => {
    try {
      const { accountNumber } = req.body;

      const account = await db.collection('accounts').findOne({ accountNumber });

      if (!account) {
        return res.status(404).json({ verified: false, message: 'Account not found' });
      }

      const customer = await db.collection('customers').findOne({ _id: new ObjectId(account.customerId) });

      if (!customer) {
        return res.status(404).json({ verified: false, message: 'Customer linked to account not found' });
      }

      return res.json({
        verified: true,
        accountHolderName: `${customer.firstName} ${customer.lastName}`
      });
    } catch (error) {
      console.error('Error verifying account:', error);
      res.status(500).json({ verified: false, error: error.message });
    }
  });
  app.post('/api/verify-phone-linked', async (req, res) => {
    try {
      const { accountNumber, phoneNumber } = req.body;

      const account = await db.collection('accounts').findOne({ accountNumber });

      if (!account) {
        return res.status(404).json({ verified: false, message: 'Account not found' });
      }

      const customer = await db.collection('customers').findOne({ _id: new ObjectId(account.customerId) });

      if (!customer) {
        return res.status(404).json({ verified: false, message: 'Customer not found' });
      }

      const isMatch = customer.phone === phoneNumber;

      return res.json({
        verified: isMatch,
        message: isMatch ? 'Phone number is linked to account' : 'Phone number does not match'
      });
    } catch (error) {
      console.error('Error verifying phone link:', error);
      res.status(500).json({ verified: false, error: error.message });
    }
  });

// Update report status (for external system to update)
app.put('/api/reports/:requestId/status', async (req, res) => {
  try {
    const { requestId } = req.params;
    const { status, recordCount, fileSize, downloadUrl } = req.body;
    
    const updateData = {
      status,
      ...(recordCount && { recordCount }),
      ...(fileSize && { fileSize }),
      ...(downloadUrl && { downloadUrl }),
      updatedAt: new Date().toISOString()
    };
    
    if (status === 'completed') {
      updateData.completedAt = new Date().toISOString();
    }
    
    await db.collection('reports').updateOne(
      { requestId },
      { $set: updateData }
    );
    
    const updatedReport = await db.collection('reports').findOne({ requestId });
    res.json(transformDocument(updatedReport));
  } catch (error) {
    console.error('Error updating report status:', error);
    res.status(500).json({ error: error.message });
  }
});
// Report download endpoint (mock)
app.get('/api/reports/download/:requestId', async (req, res) => {
  try {
    const { requestId } = req.params;
    
    // Generate mock CSV content
    const csvContent = `Report ID,Generated At,Status\n${requestId},${new Date().toISOString()},Completed\n`;
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="report_${requestId}.csv"`);
    res.send(csvContent);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/health', async (req, res) => {
  console.log("Im fine");
});
app.post('/api/verify-pan', async (req, res) => {
  try {
    const { panNumber } = req.body;

    if (!panNumber) {
      return res.status(400).json({ verified: false, message: 'PAN number is required' });
    }

    // Check in KYC collection for the PAN number
    const kycRecord = await db.collection('kyc').findOne({ panNumber: panNumber });

    if (!kycRecord) {
      return res.status(404).json({ verified: false, message: 'PAN number not found' });
    }

    // Fetch customer linked to this KYC record
    const customer = await db.collection('customers').findOne({ _id: new ObjectId(kycRecord.customerId) });

    res.json({
      verified: true,
      message: 'PAN number exists',
      customerName: customer ? `${customer.firstName} ${customer.lastName}` : null,
      customerId: kycRecord.customerId
    });

  } catch (error) {
    console.error('Error verifying PAN number:', error);
    res.status(500).json({ verified: false, error: error.message });
  }
});


app.post('/api/auth-token', (req, res) => {
  try {
    const payload = {
      role: 'admin'
    };

    // Pass expiry to signToken if it supports options
    const token = signToken(payload, { expiresIn: '15m' });

    res.json({
      success: true,
      token,
      expires_in_minutes: 15
    });
  } catch (error) {
    console.error('Error generating token:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});



// Generic error handler for undefined routes
app.use('/api/*', (req, res) => {
  res.status(404).json({
    error: 'API endpoint not found',
    method: req.method,
    path: req.path,
    message: `The endpoint ${req.method} ${req.path} does not exist`,
    availableEndpoints: [
      'GET /api',
      'GET /api/health',
      'GET,POST,PUT,DELETE /api/banks',
      'GET,POST,PUT,DELETE /api/branches',
      'GET,POST,PUT,DELETE /api/customers',
      'GET,POST,PUT,DELETE /api/kyc',
      'GET,POST,PUT,DELETE /api/employees',
      'GET,POST,PUT,DELETE /api/accounts',
      'GET,POST,PUT,DELETE /api/transactions',
      'POST /api/reports/request',
      'GET /api/reports/status/:requestId'
    ]
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({
    error: 'Internal server error',
    message: error.message,
    timestamp: new Date().toISOString()
  });
});

// Start server
connectToMongoDB().then(() => {
 app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
}).catch(err=> {
  console.error('failed to connect to MongoDb',err);
})
