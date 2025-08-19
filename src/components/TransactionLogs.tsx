// import React, { useState, useEffect } from 'react';
// import { 
//   FileText, 
//   Search, 
//   Filter, 
//   Download, 
//   RefreshCw, 
//   Clock,
//   ArrowUpDown,
//   CreditCard,
//   AlertCircle,
//   CheckCircle,
//   Eye
// } from 'lucide-react';

// interface Transaction {
//   id: string;
//   accountId: string;
//   type: string;
//   amount: number;
//   balance: number;
//   description: string;
//   referenceNumber: string;
//   fromAccountNumber?: string;
//   toAccountNumber?: string;
//   apiSource?: string;
//   operationType?: string;
//   transactionId?: string;
//   createdAt: string;
// }

// interface TransactionSummary {
//   totalTransactions: number;
//   byOperationType: { [key: string]: number };
//   byApiSource: { [key: string]: number };
//   totalAmount: number;
//   dateRange: { startDate: string; endDate: string };
// }

// export default function TransactionLogs() {
//   const [transactions, setTransactions] = useState<Transaction[]>([]);
//   const [summary, setSummary] = useState<TransactionSummary | null>(null);
//   const [loading, setLoading] = useState(false);
//   const [searchFilters, setSearchFilters] = useState({
//     accountNumber: '',
//     operationType: '',
//     apiSource: '',
//     startDate: '',
//     endDate: '',
//     limit: '100'
//   });

//   useEffect(() => {
//     fetchApiTransactionSummary();
//   }, []);

//   const fetchApiTransactionSummary = async () => {
//     try {
//       setLoading(true);
//       const response = await fetch('/api/transactions/api-summary');
//       const data = await response.json();
      
//       if (data.success) {
//         setSummary(data.summary);
//         setTransactions(data.transactions || []);
//       }
//     } catch (error) {
//       console.error('Error fetching API transaction summary:', error);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const searchTransactions = async () => {
//     try {
//       setLoading(true);
//       const params = new URLSearchParams();
      
//       Object.entries(searchFilters).forEach(([key, value]) => {
//         if (value) params.append(key, value);
//       });

//       const response = await fetch(`/api/transactions/search?${params}`);
//       const data = await response.json();
      
//       if (data.success) {
//         setTransactions(data.transactions);
//       }
//     } catch (error) {
//       console.error('Error searching transactions:', error);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const getTransactionHistory = async (accountNumber: string) => {
//     try {
//       setLoading(true);
//       const response = await fetch(`/api/transactions/history/${accountNumber}`);
//       const data = await response.json();
      
//       if (data.success) {
//         setTransactions(data.transactions);
//       } else {
//         alert(data.error || 'Account not found');
//       }
//     } catch (error) {
//       console.error('Error fetching transaction history:', error);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const exportTransactions = () => {
//     if (transactions.length === 0) {
//       alert('No transactions to export');
//       return;
//     }

//     const headers = [
//       'Transaction ID',
//       'Account ID', 
//       'Type',
//       'Amount',
//       'Balance',
//       'Description',
//       'Reference Number',
//       'From Account',
//       'To Account',
//       'API Source',
//       'Operation Type',
//       'Created At'
//     ];

//     const csvContent = [
//       headers.join(','),
//       ...transactions.map(t => [
//         t.transactionId || t.id,
//         t.accountId,
//         t.type,
//         t.amount,
//         t.balance,
//         `"${t.description}"`,
//         t.referenceNumber,
//         t.fromAccountNumber || '',
//         t.toAccountNumber || '',
//         t.apiSource || '',
//         t.operationType || '',
//         t.createdAt
//       ].join(','))
//     ].join('\n');

//     const blob = new Blob([csvContent], { type: 'text/csv' });
//     const url = window.URL.createObjectURL(blob);
//     const a = document.createElement('a');
//     a.href = url;
//     a.download = `transaction_logs_${new Date().toISOString().split('T')[0]}.csv`;
//     a.click();
//     window.URL.revokeObjectURL(url);
//   };

//   const getTypeColor = (type: string) => {
//     switch (type) {
//       case 'transfer_in':
//       case 'refund_in':
//         return 'text-green-600 bg-green-50';
//       case 'transfer_out':
//       case 'refund_out':
//         return 'text-red-600 bg-red-50';
//       case 'balance_inquiry':
//         return 'text-blue-600 bg-blue-50';
//       default:
//         return 'text-gray-600 bg-gray-50';
//     }
//   };

//   const getApiSourceColor = (source: string) => {
//     switch (source) {
//       case 'api_transfer':
//         return 'bg-blue-100 text-blue-800';
//       case 'api_settle':
//         return 'bg-purple-100 text-purple-800';
//       case 'api_refund':
//         return 'bg-orange-100 text-orange-800';
//       case 'api_check':
//         return 'bg-green-100 text-green-800';
//       default:
//         return 'bg-gray-100 text-gray-800';
//     }
//   };

//   return (
//     <div className="bg-white rounded-lg shadow-lg p-6">
//       <div className="flex items-center justify-between mb-6">
//         <div className="flex items-center gap-3">
//           <FileText className="h-6 w-6 text-indigo-600" />
//           <h2 className="text-2xl font-bold text-gray-800">API Transaction Logs</h2>
//         </div>
//         <div className="flex items-center gap-2">
//           <button
//             onClick={fetchApiTransactionSummary}
//             disabled={loading}
//             className="flex items-center gap-2 px-3 py-1 bg-blue-100 text-blue-800 rounded-lg hover:bg-blue-200 transition-colors"
//           >
//             <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
//             Refresh
//           </button>
//           <button
//             onClick={exportTransactions}
//             className="flex items-center gap-2 px-3 py-1 bg-green-100 text-green-800 rounded-lg hover:bg-green-200 transition-colors"
//           >
//             <Download className="h-4 w-4" />
//             Export CSV
//           </button>
//         </div>
//       </div>

//       {/* Summary Cards */}
//       {summary && (
//         <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
//           <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
//             <div className="flex items-center gap-2">
//               <ArrowUpDown className="h-5 w-5 text-blue-600" />
//               <div>
//                 <p className="text-sm text-blue-600">Total API Transactions</p>
//                 <p className="text-xl font-bold text-blue-800">{summary.totalTransactions}</p>
//               </div>
//             </div>
//           </div>
//           <div className="bg-green-50 border border-green-200 rounded-lg p-4">
//             <div className="flex items-center gap-2">
//               <CreditCard className="h-5 w-5 text-green-600" />
//               <div>
//                 <p className="text-sm text-green-600">Total Amount</p>
//                 <p className="text-xl font-bold text-green-800">₹{summary.totalAmount.toLocaleString()}</p>
//               </div>
//             </div>
//           </div>
//           <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
//             <div className="flex items-center gap-2">
//               <Clock className="h-5 w-5 text-purple-600" />
//               <div>
//                 <p className="text-sm text-purple-600">Transfers</p>
//                 <p className="text-xl font-bold text-purple-800">{summary.byOperationType.transfer || 0}</p>
//               </div>
//             </div>
//           </div>
//           <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
//             <div className="flex items-center gap-2">
//               <Eye className="h-5 w-5 text-orange-600" />
//               <div>
//                 <p className="text-sm text-orange-600">Balance Checks</p>
//                 <p className="text-xl font-bold text-orange-800">{summary.byOperationType.check || 0}</p>
//               </div>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Search and Filter */}
//       <div className="bg-gray-50 rounded-lg p-4 mb-6">
//         <h3 className="font-semibold mb-4 flex items-center gap-2">
//           <Filter className="h-5 w-5" />
//           Search & Filter Transactions
//         </h3>
//         <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">Account Number</label>
//             <input
//               type="text"
//               value={searchFilters.accountNumber}
//               onChange={(e) => setSearchFilters({ ...searchFilters, accountNumber: e.target.value })}
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
//               placeholder="Enter account number"
//             />
//           </div>
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">Operation Type</label>
//             <select
//               value={searchFilters.operationType}
//               onChange={(e) => setSearchFilters({ ...searchFilters, operationType: e.target.value })}
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
//             >
//               <option value="">All Operations</option>
//               <option value="transfer">Transfer</option>
//               <option value="settle">Settle</option>
//               <option value="refund">Refund</option>
//               <option value="check">Check</option>
//             </select>
//           </div>
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">API Source</label>
//             <select
//               value={searchFilters.apiSource}
//               onChange={(e) => setSearchFilters({ ...searchFilters, apiSource: e.target.value })}
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
//             >
//               <option value="">All Sources</option>
//               <option value="api_transfer">API Transfer</option>
//               <option value="api_settle">API Settle</option>
//               <option value="api_refund">API Refund</option>
//               <option value="api_check">API Check</option>
//             </select>
//           </div>
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
//             <input
//               type="date"
//               value={searchFilters.startDate}
//               onChange={(e) => setSearchFilters({ ...searchFilters, startDate: e.target.value })}
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
//             />
//           </div>
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
//             <input
//               type="date"
//               value={searchFilters.endDate}
//               onChange={(e) => setSearchFilters({ ...searchFilters, endDate: e.target.value })}
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
//             />
//           </div>
//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-1">Limit</label>
//             <select
//               value={searchFilters.limit}
//               onChange={(e) => setSearchFilters({ ...searchFilters, limit: e.target.value })}
//               className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
//             >
//               <option value="50">50</option>
//               <option value="100">100</option>
//               <option value="200">200</option>
//               <option value="500">500</option>
//             </select>
//           </div>
//         </div>
//         <div className="flex gap-3 mt-4">
//           <button
//             onClick={searchTransactions}
//             disabled={loading}
//             className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
//           >
//             <Search className="h-4 w-4" />
//             Search Transactions
//           </button>
//           <button
//             onClick={() => {
//               setSearchFilters({
//                 accountNumber: '',
//                 operationType: '',
//                 apiSource: '',
//                 startDate: '',
//                 endDate: '',
//                 limit: '100'
//               });
//               fetchApiTransactionSummary();
//             }}
//             className="px-4 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors"
//           >
//             Clear Filters
//           </button>
//         </div>
//       </div>

//       {/* Quick Account Search */}
//       <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
//         <h3 className="font-semibold mb-3 text-yellow-800">Quick Account History</h3>
//         <div className="flex gap-3">
//           <input
//             type="text"
//             placeholder="Enter account number for quick history"
//             className="flex-1 px-3 py-2 border border-yellow-300 rounded-lg"
//             onKeyPress={(e) => {
//               if (e.key === 'Enter') {
//                 const accountNumber = (e.target as HTMLInputElement).value;
//                 if (accountNumber) {
//                   getTransactionHistory(accountNumber);
//                 }
//               }
//             }}
//           />
//           <button
//             onClick={() => {
//               const input = document.querySelector('input[placeholder*="quick history"]') as HTMLInputElement;
//               if (input?.value) {
//                 getTransactionHistory(input.value);
//               }
//             }}
//             className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors"
//           >
//             Get History
//           </button>
//         </div>
//       </div>

//       {/* Transaction List */}
//       <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
//         <div className="bg-gray-50 px-4 py-3 border-b">
//           <h3 className="font-semibold">Transaction Records ({transactions.length})</h3>
//         </div>
        
//         {loading ? (
//           <div className="flex items-center justify-center p-8">
//             <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
//           </div>
//         ) : transactions.length === 0 ? (
//           <div className="text-center py-8 text-gray-500">
//             <AlertCircle className="h-12 w-12 mx-auto mb-3 text-gray-300" />
//             <p>No API transactions found</p>
//             <p className="text-sm">Transactions will appear here when API operations are performed</p>
//           </div>
//         ) : (
//           <div className="max-h-96 overflow-y-auto">
//             <div className="space-y-2 p-4">
//               {transactions.map(transaction => (
//                 <div key={transaction.id} className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors">
//                   <div className="flex justify-between items-start">
//                     <div className="flex-1">
//                       <div className="flex items-center gap-3 mb-2">
//                         <span className={`px-2 py-1 rounded-full text-xs font-medium ${getTypeColor(transaction.type)}`}>
//                           {transaction.type.replace('_', ' ').toUpperCase()}
//                         </span>
//                         {transaction.apiSource && (
//                           <span className={`px-2 py-1 rounded-full text-xs font-medium ${getApiSourceColor(transaction.apiSource)}`}>
//                             {transaction.apiSource.replace('api_', '').toUpperCase()}
//                           </span>
//                         )}
//                         {transaction.operationType && (
//                           <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
//                             {transaction.operationType.toUpperCase()}
//                           </span>
//                         )}
//                       </div>
                      
//                       <h4 className="font-medium text-gray-800 mb-1">{transaction.description}</h4>
                      
//                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-600">
//                         <div>
//                           <p><strong>Reference:</strong> {transaction.referenceNumber}</p>
//                           <p><strong>Transaction ID:</strong> {transaction.transactionId || 'N/A'}</p>
//                           <p><strong>Account ID:</strong> {transaction.accountId}</p>
//                         </div>
//                         <div>
//                           {transaction.fromAccountNumber && (
//                             <p><strong>From Account:</strong> {transaction.fromAccountNumber}</p>
//                           )}
//                           {transaction.toAccountNumber && (
//                             <p><strong>To Account:</strong> {transaction.toAccountNumber}</p>
//                           )}
//                           <p><strong>Timestamp:</strong> {new Date(transaction.createdAt).toLocaleString()}</p>
//                         </div>
//                       </div>
//                     </div>
                    
//                     <div className="text-right ml-4">
//                       <p className={`text-lg font-bold ${
//                         transaction.type.includes('_in') || transaction.type === 'deposit' 
//                           ? 'text-green-600' 
//                           : transaction.type === 'balance_inquiry'
//                           ? 'text-blue-600'
//                           : 'text-red-600'
//                       }`}>
//                         {transaction.type === 'balance_inquiry' ? '₹0' : 
//                          transaction.type.includes('_in') || transaction.type === 'deposit' ? '+' : '-'}
//                         {transaction.amount > 0 ? `₹${transaction.amount.toLocaleString()}` : ''}
//                       </p>
//                       <p className="text-sm text-gray-600">Balance: ₹{transaction.balance.toLocaleString()}</p>
//                     </div>
//                   </div>
//                 </div>
//               ))}
//             </div>
//           </div>
//         )}
//       </div>

//       {/* Operation Type Summary */}
//       {summary && (
//         <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
//           <div className="bg-gray-50 rounded-lg p-4">
//             <h3 className="font-semibold mb-3">Operations Summary</h3>
//             <div className="space-y-2">
//               {Object.entries(summary.byOperationType).map(([type, count]) => (
//                 <div key={type} className="flex justify-between items-center">
//                   <span className="capitalize text-gray-700">{type}</span>
//                   <span className="font-medium text-gray-900">{count}</span>
//                 </div>
//               ))}
//             </div>
//           </div>
          
//           <div className="bg-gray-50 rounded-lg p-4">
//             <h3 className="font-semibold mb-3">API Sources Summary</h3>
//             <div className="space-y-2">
//               {Object.entries(summary.byApiSource).map(([source, count]) => (
//                 <div key={source} className="flex justify-between items-center">
//                   <span className="text-gray-700">{source.replace('api_', '').toUpperCase()}</span>
//                   <span className="font-medium text-gray-900">{count}</span>
//                 </div>
//               ))}
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }