// import { logToFile } from '../Logger/logger.js';

// // Transaction logging utility for API operations
// export class TransactionLogger {
//   constructor(db) {
//     this.db = db;
//   }

//   // Log transaction for API operations
//   async logApiTransaction(operationType, fromAccountNumber, toAccountNumber, amount, transactionId, additionalData = {}) {
//     try {
//       const timestamp = new Date().toISOString();
      
//       // Get account details
//       const fromAccount = fromAccountNumber ? await this.db.collection('accounts').findOne({ accountNumber: fromAccountNumber }) : null;
//       const toAccount = toAccountNumber ? await this.db.collection('accounts').findOne({ accountNumber: toAccountNumber }) : null;

//       // Create transaction records
//       const transactions = [];

//       // For sender account (debit transaction)
//       if (fromAccount && operationType !== 'check') {
//         const debitTransaction = {
//           accountId: fromAccount._id.toString(),
//           type: operationType === 'refund' ? 'refund_out' : 'transfer_out',
//           amount: amount,
//           balance: fromAccount.balance, // Will be updated after the operation
//           description: this.getTransactionDescription(operationType, 'debit', toAccountNumber, additionalData),
//           referenceNumber: transactionId || `API_${operationType.toUpperCase()}_${Date.now()}`,
//           toAccountId: toAccount ? toAccount._id.toString() : null,
//           fromAccountNumber: fromAccountNumber,
//           toAccountNumber: toAccountNumber,
//           apiSource: `api_${operationType}`,
//           operationType: operationType,
//           transactionId: transactionId,
//           createdAt: timestamp
//         };
//         transactions.push(debitTransaction);
//       }

//       // For receiver account (credit transaction)
//       if (toAccount && operationType !== 'check') {
//         const creditTransaction = {
//           accountId: toAccount._id.toString(),
//           type: operationType === 'refund' ? 'refund_in' : 'transfer_in',
//           amount: amount,
//           balance: toAccount.balance, // Will be updated after the operation
//           description: this.getTransactionDescription(operationType, 'credit', fromAccountNumber, additionalData),
//           referenceNumber: transactionId || `API_${operationType.toUpperCase()}_${Date.now()}`,
//           toAccountId: toAccount._id.toString(),
//           fromAccountNumber: fromAccountNumber,
//           toAccountNumber: toAccountNumber,
//           apiSource: `api_${operationType}`,
//           operationType: operationType,
//           transactionId: transactionId,
//           createdAt: timestamp
//         };
//         transactions.push(creditTransaction);
//       }

//       // For check operation (balance inquiry)
//       if (operationType === 'check' && fromAccount) {
//         const checkTransaction = {
//           accountId: fromAccount._id.toString(),
//           type: 'balance_inquiry',
//           amount: 0, // No amount transfer for check
//           balance: fromAccount.balance,
//           description: `Balance inquiry via API - Account: ${fromAccountNumber}`,
//           referenceNumber: transactionId || `API_CHECK_${Date.now()}`,
//           fromAccountNumber: fromAccountNumber,
//           apiSource: 'api_check',
//           operationType: 'check',
//           transactionId: transactionId,
//           createdAt: timestamp
//         };
//         transactions.push(checkTransaction);
//       }

//       // Insert all transactions into database
//       if (transactions.length > 0) {
//         const result = await this.db.collection('transactions').insertMany(transactions);
        
//         // Log to file
//         logToFile(`API Transaction logged: ${operationType} - ${transactions.length} records created`);
        
//         // Update account balances in transaction records after the actual transfer
//         await this.updateTransactionBalances(transactions);
        
//         return {
//           success: true,
//           transactionCount: transactions.length,
//           transactionIds: Object.values(result.insertedIds).map(id => id.toString()),
//           transactions: transactions
//         };
//       }

//       return { success: true, transactionCount: 0, message: 'No transactions to log' };

//     } catch (error) {
//       console.error('❌ Error logging API transaction:', error);
//       logToFile(`ERROR logging transaction: ${error.message}`);
//       return { success: false, error: error.message };
//     }
//   }

//   // Update transaction balances after the actual transfer
//   async updateTransactionBalances(transactions) {
//     try {
//       for (const transaction of transactions) {
//         if (transaction.accountId) {
//           // Get updated account balance
//           const account = await this.db.collection('accounts').findOne({ _id: new ObjectId(transaction.accountId) });
//           if (account) {
//             // Update the transaction record with the correct balance
//             await this.db.collection('transactions').updateOne(
//               { referenceNumber: transaction.referenceNumber, accountId: transaction.accountId },
//               { $set: { balance: account.balance } }
//             );
//           }
//         }
//       }
//     } catch (error) {
//       console.error('❌ Error updating transaction balances:', error);
//     }
//   }

//   // Generate appropriate transaction descriptions
//   getTransactionDescription(operationType, transactionType, otherAccountNumber, additionalData) {
//     const descriptions = {
//       transfer: {
//         debit: `Fund transfer to ${otherAccountNumber} via API`,
//         credit: `Fund transfer from ${otherAccountNumber} via API`
//       },
//       settle: {
//         debit: `Settlement payment to merchant ${otherAccountNumber} via API`,
//         credit: `Settlement received from ${otherAccountNumber} via API`
//       },
//       refund: {
//         debit: `Refund payment to ${otherAccountNumber} via API`,
//         credit: `Refund received from ${otherAccountNumber} via API`
//       },
//       check: {
//         inquiry: `Balance inquiry via API`
//       }
//     };

//     if (operationType === 'check') {
//       return descriptions.check.inquiry;
//     }

//     return descriptions[operationType]?.[transactionType] || `${operationType} operation via API`;
//   }

//   // Get transaction history for an account
//   async getAccountTransactionHistory(accountNumber, limit = 50) {
//     try {
//       const account = await this.db.collection('accounts').findOne({ accountNumber });
//       if (!account) {
//         return { success: false, error: 'Account not found' };
//       }

//       const transactions = await this.db.collection('transactions')
//         .find({ accountId: account._id.toString() })
//         .sort({ createdAt: -1 })
//         .limit(limit)
//         .toArray();

//       return {
//         success: true,
//         accountNumber: accountNumber,
//         transactionCount: transactions.length,
//         transactions: transactions.map(t => ({
//           id: t._id.toString(),
//           ...t
//         }))
//       };
//     } catch (error) {
//       console.error('❌ Error fetching transaction history:', error);
//       return { success: false, error: error.message };
//     }
//   }

//   // Get API transaction summary
//   async getApiTransactionSummary(startDate, endDate) {
//     try {
//       const query = {
//         apiSource: { $exists: true },
//         createdAt: {
//           $gte: startDate || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), // Default: last 24 hours
//           $lte: endDate || new Date().toISOString()
//         }
//       };

//       const transactions = await this.db.collection('transactions').find(query).toArray();
      
//       const summary = {
//         totalTransactions: transactions.length,
//         byOperationType: {},
//         byApiSource: {},
//         totalAmount: 0,
//         dateRange: { startDate: query.createdAt.$gte, endDate: query.createdAt.$lte }
//       };

//       transactions.forEach(t => {
//         // Count by operation type
//         const opType = t.operationType || 'unknown';
//         summary.byOperationType[opType] = (summary.byOperationType[opType] || 0) + 1;

//         // Count by API source
//         const apiSource = t.apiSource || 'unknown';
//         summary.byApiSource[apiSource] = (summary.byApiSource[apiSource] || 0) + 1;

//         // Sum amounts (only for actual transfers, not balance inquiries)
//         if (t.type !== 'balance_inquiry') {
//           summary.totalAmount += t.amount || 0;
//         }
//       });

//       return { success: true, summary, transactions };
//     } catch (error) {
//       console.error('❌ Error getting API transaction summary:', error);
//       return { success: false, error: error.message };
//     }
//   }
// }