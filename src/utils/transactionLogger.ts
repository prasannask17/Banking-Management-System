// import { MongoClient } from 'mongodb';

// const MONGODB_URI = 'mongodb+srv://prasannask17:12345@soa.gojpgch.mongodb.net/?retryWrites=true&w=majority&appName=SOA';
// const DB_NAME = 'Banking';

// export async function logTransaction({ type, from, to, amount, status }) {
//   const client = new MongoClient(MONGODB_URI);
//   try {
//     await client.connect();
//     const db = client.db(DB_NAME);
//     await db.collection('transaction_logs').insertOne({
//       type,
//       from,
//       to,
//       amount,
//       status,
//       timestamp: new Date(),
//       transactionId: `BANKTXN-${Date.now()}`
//     });
//   } finally {
//     await client.close(); // Important to avoid memory leaks
//   }
// }
