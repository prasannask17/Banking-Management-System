import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  TrendingUp, 
  TrendingDown, 
  ArrowUpDown, 
  Receipt, 
  User,
  LogOut,
  DollarSign,
  Calendar,
  AlertCircle,
  CheckCircle,
  Building2,
  MapPin,
  Info,
  Plus,
  PiggyBank,
  FileText,
  Calculator,
  Briefcase,
  Home,
  Car,
  GraduationCap,
  Clock,
  RefreshCw
} from 'lucide-react';
import { Customer, Account, Transaction, Bank, Branch, KYC } from '../types';
import LoanEligibility from './LoanEligibility';
import LoanApplicationForm from'./LoanApplicationForm';
import jsPDF from 'jspdf';
import 'jspdf-autotable';declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => void;
  }
}interface CustomerPortalProps {
  customer: Customer;
  accounts: Account[];
  transactions: Transaction[];
  banks: Bank[];
  branches: Branch[];
  kycRecords: KYC[];
  onLogout: () => void;
  onDeposit: (accountId: string, amount: number, description: string) => void;
  onWithdraw: (accountId: string, amount: number, description: string) => void;
  onTransfer: (fromAccountId: string, toAccountId: string, amount: number, description: string) => void;
  onCheckWithdrawEligibility: (customerId: string, amount: number) => Promise<{ eligible: boolean; message: string }>;
}

interface LoanType {
  id: string;
  name: string;
  description: string;
  icon: React.ElementType;
  minIncome: number;
  minCibilScore: number;
  accountTypes: string[];
  interestRate: string;
  maxAmount: string;
  tenure: string;
  features: string[];
}
interface CibilScoreResponse {
  success: boolean;
  pan_card_number: string;
  customer_name: string;
  cibil_score: number;
  calculated_at: string;
}

interface StatementEntry {
  id: string;
  date: Date;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER_IN' | 'TRANSFER_OUT';
  description: string;
  amount: number;
  balance?: number;
  source: 'transactions' | 'transferLogs';
  referenceNumber?: string;
}

// Function to fetch statement data from both collections
async function fetchAccountStatement(accountNumber: string): Promise<{ 
  statement: StatementEntry[], 
  error?: string 
}> {
  try {
    console.log(`🔍 Fetching statement for account: ${accountNumber}`);

    // Fetch transactions from transactions collection
   const transactionsResponse = await fetch(`http://localhost:5000/api/transactions?accountNumber=${encodeURIComponent(accountNumber)}`);
    let transactionsData = { transactions: [] };
    
    if (transactionsResponse.ok) {
      transactionsData = await transactionsResponse.json();
      console.log(`📊 Found ${transactionsData.transactions?.length || 0} transactions`);
    } else {
      console.warn('⚠️ Failed to fetch transactions:', transactionsResponse.status, transactionsResponse.statusText);
      // Try alternative endpoint format
      const altTransactionsResponse = await fetch(`http://localhost:5000/transactions?accountNumber=${encodeURIComponent(accountNumber)}`);
      if (altTransactionsResponse.ok) {
        transactionsData = await altTransactionsResponse.json();
        console.log(`📊 Found ${transactionsData.transactions?.length || 0} transactions (alt endpoint)`);
      }
    }

    // Fetch transfer logs from transferLogs collection
    const transfersResponse = await fetch(`http://localhost:5000/api/transfer-logs?accountNumber=${encodeURIComponent(accountNumber)}`);
    let transfersData = { logs: [] };
    
    if (transfersResponse.ok) {
      transfersData = await transfersResponse.json();
      console.log(`💸 Found ${transfersData.logs?.length || 0} transfer logs`);
    } else {
      console.warn('⚠️ Failed to fetch transfer logs:', transfersResponse.status, transfersResponse.statusText);
      // Try alternative endpoint format
      const altTransfersResponse = await fetch(`http://localhost:5000/transfer-logs?accountNumber=${encodeURIComponent(accountNumber)}`);
      if (altTransfersResponse.ok) {
        transfersData = await altTransfersResponse.json();
        console.log(`💸 Found ${transfersData.logs?.length || 0} transfer logs (alt endpoint)`);
      }
    }

    // Process transactions
    const transactionEntries: StatementEntry[] = (transactionsData.transactions || []).map((tx: any) => ({
      id: tx._id || tx.id || `tx_${Date.now()}_${Math.random()}`,
      date: new Date(tx.timestamp || tx.createdAt || tx.date || Date.now()),
      type: tx.type === 'deposit' ? 'DEPOSIT' : 'WITHDRAWAL',
      description: tx.description || `${tx.type === 'deposit' ? 'Cash Deposit' : 'Cash Withdrawal'}`,
      amount: Math.abs(tx.amount),
      balance: tx.balance,
      source: 'transactions' as const,
      referenceNumber: tx.referenceNumber || tx.transactionId
    }));

    // Process transfer logs
    const transferEntries: StatementEntry[] = (transfersData.logs || []).map((transfer: any) => {
      const isIncoming = transfer.to === accountNumber;
      
      return {
        id: transfer._id || transfer.id || `tr_${Date.now()}_${Math.random()}`,
        date: new Date(transfer.timestamp || transfer.createdAt || transfer.date || Date.now()),
        type: isIncoming ? 'TRANSFER_IN' : 'TRANSFER_OUT',
        description: isIncoming 
          ? `Transfer from ${transfer.from}` 
          : `Transfer to ${transfer.to}`,
        amount: Math.abs(transfer.amount),
        balance: transfer.balance,
        source: 'transferLogs' as const,
        referenceNumber: transfer.transferId || transfer.referenceNumber
      };
    });

    // Combine and sort all entries by date (newest first)
    const combinedStatement = [...transactionEntries, ...transferEntries]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    console.log(`✅ Combined statement: ${combinedStatement.length} entries`);
    console.log('📋 Statement entries:', combinedStatement);
    
    return { statement: combinedStatement };

  } catch (error: any) {
    console.error('❌ Error fetching account statement:', error);
    return { 
      statement: [], 
      error: error.message || 'Failed to fetch statement data' 
    };
  }
}

// Statement Component
const StatementComponent = ({ validCustomerAccounts, getBankName }: {
  validCustomerAccounts: Account[];
  getBankName: (bankId: string) => string;
}) => {
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [statement, setStatement] = useState<StatementEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [debugInfo, setDebugInfo] = useState<any>(null);

  const [allAccounts, setAllAccounts] = useState([]);
  const [selectedAccountForCredit, setSelectedAccountForCredit] = useState('');
  const [selectedAccountForDebit, setSelectedAccountForDebit] = useState('');
  const [creditAmount, setCreditAmount] = useState('');
  const [debitAmount, setDebitAmount] = useState('');
  const [creditDescription, setCreditDescription] = useState('');
  const [debitDescription, setDebitDescription] = useState('');

  // Function to fetch all accounts from MongoDB
  const fetchAllAccounts = async () => {
    try {
      const response = await fetch('/api/accounts/all'); // Adjust API endpoint
      const data = await response.json();
      setAllAccounts(data);
    } catch (error) {
      console.error('Error fetching all accounts:', error);
    }
  };

  // Call this in useEffect
  useEffect(() => {
    fetchAllAccounts();
  }, []);

  // Credit operation handler
  const handleCredit = async (e) => {
    e.preventDefault();
    
    if (!selectedAccountForCredit || !creditAmount) {
      alert('Please select an account and enter amount');
      return;
    }

    try {
      const response = await fetch('/api/accounts/credit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          accountId: selectedAccountForCredit,
          amount: parseFloat(creditAmount),
          description: creditDescription || 'Credit transaction',
        }),
      });

      if (response.ok) {
        alert('Credit successful!');
        setCreditAmount('');
        setCreditDescription('');
        setSelectedAccountForCredit('');
        fetchAllAccounts(); // Refresh accounts
      } else {
        const error = await response.json();
        alert(`Error: ${error.message}`);
      }
    } catch (error) {
      console.error('Credit error:', error);
      alert('Credit failed');
    }
  };

  // Debit operation handler
  const handleDebit = async (e) => {
    e.preventDefault();
    
    if (!selectedAccountForDebit || !debitAmount) {
      alert('Please select an account and enter amount');
      return;
    }

    const selectedAccount = allAccounts.find(acc => acc._id === selectedAccountForDebit);
    if (selectedAccount && parseFloat(debitAmount) > selectedAccount.balance) {
      alert('Insufficient balance');
      return;
    }

    try {
      const response = await fetch('/api/accounts/debit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          accountId: selectedAccountForDebit,
          amount: parseFloat(debitAmount),
          description: debitDescription || 'Debit transaction',
        }),
      });

      if (response.ok) {
        alert('Debit successful!');
        setDebitAmount('');
        setDebitDescription('');
        setSelectedAccountForDebit('');
        fetchAllAccounts(); // Refresh accounts
      } else {
        const error = await response.json();
        alert(`Error: ${error.message}`);
      }
    } catch (error) {
      console.error('Debit error:', error);
      alert('Debit failed');
    }
  };


  const loadStatement = async (accountNumber: string) => {
    if (!accountNumber) {
      setStatement([]);
      setError(null);
      setLastUpdated(null);
      setDebugInfo(null);
      return;
    }

    setLoading(true);
    setError(null);
    setDebugInfo(null);
    
    try {
      console.log(`🚀 Loading statement for account: ${accountNumber}`);
      
      // Set debug info to show we're trying to fetch
      setDebugInfo({
        accountNumber,
        status: 'fetching',
        timestamp: new Date().toISOString()
      });
      
      const result = await fetchAccountStatement(accountNumber);
      
      if (result.error) {
        setError(result.error);
        setStatement([]);
        setDebugInfo({
          accountNumber,
          status: 'error',
          error: result.error,
          timestamp: new Date().toISOString()
        });
      } else {
        setStatement(result.statement);
        setLastUpdated(new Date());
        setDebugInfo({
          accountNumber,
          status: 'success',
          transactionCount: result.statement.length,
          timestamp: new Date().toISOString(),
          entries: result.statement
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load statement');
      setStatement([]);
      setDebugInfo({
        accountNumber,
        status: 'exception',
        error: err.message,
        timestamp: new Date().toISOString()
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAccountChange = (accountNumber: string) => {
    setSelectedAccount(accountNumber);
    loadStatement(accountNumber);
  };

  const refreshStatement = () => {
    if (selectedAccount) {
      loadStatement(selectedAccount);
    }
  };

  const getSelectedAccountInfo = () => {
    return validCustomerAccounts.find(acc => acc.accountNumber === selectedAccount);
  };

  const formatAmount = (amount: number, type: string) => {
    const isCredit = type === 'DEPOSIT' || type === 'TRANSFER_IN';
    const prefix = isCredit ? '+' : '-';
    return `${prefix}₹${amount.toLocaleString()}`;
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'DEPOSIT':
      case 'TRANSFER_IN':
        return 'text-green-600';
      case 'WITHDRAWAL':
      case 'TRANSFER_OUT':
        return 'text-red-600';
      default:
        return 'text-gray-600';
    }
  };

  const getTypeDisplay = (type: string) => {
    switch (type) {
      case 'DEPOSIT':
        return 'Deposit';
      case 'WITHDRAWAL':
        return 'Withdrawal';
      case 'TRANSFER_IN':
        return 'Transfer In';
      case 'TRANSFER_OUT':
        return 'Transfer Out';
      default:
        return type;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-800">Transaction Statement</h3>
        {selectedAccount && (
          <button
            onClick={refreshStatement}
            className="flex items-center gap-2 px-3 py-1 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors"
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )}
      </div>

      {/* Account Selection */}
      <div className="bg-gray-50 rounded-lg p-4">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Account for Statement
        </label>
        <select
          value={selectedAccount}
          onChange={(e) => handleAccountChange(e.target.value)}
          className="w-full max-w-md px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
        >
          <option value="">Choose an account...</option>
          {validCustomerAccounts.map(account => (
            <option key={account.id} value={account.accountNumber}>
              {account.accountNumber} - {getBankName(account.bankId)} (₹{account.balance.toLocaleString()})
            </option>
          ))}
        </select>
      </div>

      {/* Debug Information for Statement */}
      {/* {debugInfo && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
          <h4 className="font-medium text-blue-800 mb-2">🔍 Statement Debug Info:</h4>
          <div className="text-sm text-blue-700 space-y-1">
            <p>Account: {debugInfo.accountNumber}</p>
            <p>Status: {debugInfo.status}</p>
            <p>Timestamp: {debugInfo.timestamp}</p>
            {debugInfo.transactionCount !== undefined && (
              <p>Transactions Found: {debugInfo.transactionCount}</p>
            )}
            {debugInfo.error && <p className="text-red-600">Error: {debugInfo.error}</p>}
            <details className="mt-2">
              <summary className="cursor-pointer font-medium">Show API Response</summary>
              <pre className="mt-2 text-xs bg-white p-2 rounded border overflow-auto max-h-40">
                {JSON.stringify(debugInfo, null, 2)}
              </pre>
            </details>
          </div>
        </div>
      )} */}

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-red-600" />
            <div>
              <h4 className="font-medium text-red-800">Error Loading Statement</h4>
              <p className="text-red-700 text-sm mt-1">{error}</p>
              <p className="text-red-600 text-xs mt-1">
                Check browser console for detailed error logs and verify API endpoints are running.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Statement Display */}
      {selectedAccount && !error && (
        <div className="bg-white rounded-lg border shadow-sm overflow-hidden">
          {/* Statement Header */}
          <div className="bg-gradient-to-r from-green-600 to-green-700 text-white p-6">
            <div className="flex justify-between items-start">
              <div>
                <h4 className="text-xl font-bold">Account Statement</h4>
                <p className="text-green-100 mt-1">Account: {selectedAccount}</p>
                <p className="text-green-100 text-sm">
                  Bank: {getBankName(getSelectedAccountInfo()?.bankId || '')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-green-100 text-sm">Current Balance</p>
                <p className="text-2xl font-bold">
                  ₹{getSelectedAccountInfo()?.balance.toLocaleString() || '0'}
                </p>
                {lastUpdated && (
                  <p className="text-green-200 text-xs mt-1">
                    Updated: {lastUpdated.toLocaleString()}
                  </p>
                )}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500 mx-auto"></div>
              <p className="mt-3 text-gray-500">Loading statement...</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              {statement.length > 0 ? (
                <table className="w-full">
                  <thead className="bg-gray-50 border-b">
                    <tr>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Date & Time</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Type</th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Description</th>
                      <th className="px-6 py-4 text-right text-sm font-semibold text-gray-700">Amount</th>
                      <th className="px-6 py-4 text-right text-sm font-semibold text-gray-700">Balance</th>
                      <th className="px-6 py-4 text-center text-sm font-semibold text-gray-700">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {statement.map((entry) => (
                      <tr key={entry.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">
                            {entry.date.toLocaleDateString('en-IN')}
                          </div>
                          <div className="text-xs text-gray-500">
                            {entry.date.toLocaleTimeString('en-IN')}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            entry.type === 'DEPOSIT' || entry.type === 'TRANSFER_IN'
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {getTypeDisplay(entry.type)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm text-gray-900">{entry.description}</div>
                          {entry.referenceNumber && (
                            <div className="text-xs text-gray-500">
                              Ref: {entry.referenceNumber}
                            </div>
                          )}
                        </td>
                        <td className={`px-6 py-4 text-right text-sm font-semibold ${getTypeColor(entry.type)}`}>
                          {formatAmount(entry.amount, entry.type)}
                        </td>
                        <td className="px-6 py-4 text-right text-sm text-gray-600">
                          {entry.balance ? `₹${entry.balance.toLocaleString()}` : '—'}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
                            entry.source === 'transactions' 
                              ? 'bg-blue-100 text-blue-800' 
                              : 'bg-purple-100 text-purple-800'
                          }`}>
                            {entry.source === 'transactions' ? 'Transaction' : 'Transfer'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-center py-12">
                  <Receipt className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Transactions Found</h3>
                  <p className="text-gray-500">
                    No transaction history available for this account.
                  </p>
                  <div className="mt-4 text-sm text-gray-600">
                    <p>Possible reasons:</p>
                    <ul className="list-disc list-inside mt-2 space-y-1">
                      <li>API endpoints are not running (check localhost:5000)</li>
                      <li>No data exists for account: {selectedAccount}</li>
                      <li>Database connection issues</li>
                      <li>Incorrect API endpoint URLs</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Summary Stats */}
      {statement.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-green-50 rounded-lg p-4 border border-green-200">
            <div className="flex items-center gap-3">
              <TrendingUp className="h-8 w-8 text-green-600" />
              <div>
                <p className="text-sm text-green-700">Total Credits</p>
                <p className="text-xl font-bold text-green-800">
                  ₹{statement
                    .filter(e => e.type === 'DEPOSIT' || e.type === 'TRANSFER_IN')
                    .reduce((sum, e) => sum + e.amount, 0)
                    .toLocaleString()}
                </p>
              </div>
            </div>
          </div>
          
          <div className="bg-red-50 rounded-lg p-4 border border-red-200">
            <div className="flex items-center gap-3">
              <TrendingDown className="h-8 w-8 text-red-600" />
              <div>
                <p className="text-sm text-red-700">Total Debits</p>
                <p className="text-xl font-bold text-red-800">
                  ₹{statement
                    .filter(e => e.type === 'WITHDRAWAL' || e.type === 'TRANSFER_OUT')
                    .reduce((sum, e) => sum + e.amount, 0)
                    .toLocaleString()}
                </p>
              </div>
            </div>
          </div>
          
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <div className="flex items-center gap-3">
              <Receipt className="h-8 w-8 text-blue-600" />
              <div>
                <p className="text-sm text-blue-700">Total Transactions</p>
                <p className="text-xl font-bold text-blue-800">{statement.length}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function CustomerPortal({ 
  customer, 
  accounts, 
  transactions, 
  banks,
  branches,
  kycRecords,
  onLogout,
  onDeposit,
  onWithdraw,
  onTransfer,
  onCheckWithdrawEligibility
}: CustomerPortalProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'credit-debit' | 'transfer'| 'loans' | 'statement' | 'statement(BANK)' | 'accountStatement'>('overview');
  // const [activeTab, setActiveTab] = useState<'overview' | 'credit-debit' | 'transfer' | 'statement'>('overview');
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [toAccount, setToAccount] = useState<string>('');
  const [withdrawEligibility, setWithdrawEligibility] = useState<{ eligible: boolean; message: string } | null>(null);
  const [showDebugInfo, setShowDebugInfo] = useState(false);
  const [activesTab, setActivesTab] = useState<'eligibility' | 'apply' | 'status'>('eligibility');
  const [applications, setApplications] = useState<any[]>([]);
  const [loadingApplications, setLoadingApplications] = useState(true);

  const [bank, setBank] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loans, setLoans] = useState([]);

  const [cibilScore, setCibilScore] = useState<number | null>(null);
  const [cibilLoading, setCibilLoading] = useState(false);
  const [cibilError, setCibilError] = useState<string | null>(null);
  const [cibilLastUpdated, setCibilLastUpdated] = useState<string | null>(null);
  const [cibilCustomerName, setCibilCustomerName] = useState<string | null>(null);

  const customerAccounts = accounts.filter(acc => acc.customerId === customer.id);
  const customerTransactions = transactions.filter(t => 
    customerAccounts.some(acc => acc.id === t.accountId)
  ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // Get KYC record for this customer
 // Match KYC records by PAN number instead of customer ID
    const customerKYCs = kycRecords.filter(kyc => kyc.panNumber === customer.panNumber);

      // Combine all linked banks from multiple KYC records
    const allLinkedBanks = customerKYCs.reduce((banks, kyc) => {
      return [...banks, ...(kyc.linkedBanks || [])];
    }, []);

    // Remove duplicates
    const uniqueLinkedBanks = [...new Set(allLinkedBanks)];

    // Create a combined KYC object for display
    const customerKYC = customerKYCs.length > 0 ? {
      ...customerKYCs[0], // Use first record as base
      linkedBanks: uniqueLinkedBanks,
      verificationStatus: customerKYCs.every(kyc => kyc.verificationStatus === 'verified') 
        ? 'verified' 
        : 'pending'
    } : null;

  console.log('Debug: All Linked Banks before dedup:', allLinkedBanks);
  console.log('Debug: Unique Linked Banks:', uniqueLinkedBanks);

// Get banks associated with customer's PAN through ALL KYC records
const associatedBanks = customerKYC 
  ? banks.filter(bank => uniqueLinkedBanks.includes(bank.id))
  : [];
   // Get branches for associated banks
  const associatedBranches = branches.filter(branch => 
    associatedBanks.some(bank => bank.id === branch.bankId)
  );

  // Filter customer accounts to only show those from associated banks
  const validCustomerAccounts = customerAccounts.filter(account => 
    associatedBanks.some(bank => bank.id === account.bankId)
  );

  const totalBalance = validCustomerAccounts.reduce((sum, acc) => sum + acc.balance, 0);

  // Check if customer has business accounts (current accounts are typically business)
  const hasBusinessAccount = validCustomerAccounts.some(acc => acc.accountType === 'current');
  const accountTypes = [...new Set(validCustomerAccounts.map(acc => acc.accountType))];


const fetchCustomerApplications = async () => {
  try {
    const res = await fetch(`http://localhost:5000/api/loans?customerId=${customer.id}`);
    if (!res.ok) throw new Error("Failed to load loan applications");

    const data = await res.json();
    setApplications(Array.isArray(data) ? data : []);
  } catch (err) {
    console.error("Error fetching applications:", err);
    setApplications([]);
  } finally {
    setLoadingApplications(false);
  }
};

// Load on component mount
useEffect(() => {
  fetchCustomerApplications();
}, [customer.id]);

const fetchCibilScore = async () => {
  setCibilLoading(true);
  setCibilError(null);

  try {
    console.log("Fetching auth token first...");
    
    // Step 1: Get the auth token
    const authRes = await fetch('http://172.17.254.21:8005/auth_token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pan_card_number: customer.panNumber })
    });

    if (!authRes.ok) throw new Error(`Auth token API error ${authRes.status}`);
    const authData = await authRes.json();
    console.log("Auth token response:", authData);

    if (!authData.success || !authData.token) {
      throw new Error('Failed to get auth token');
    }

    const authToken = authData.token;

    // Step 2: Call CIBIL score API using the token
    console.log("Fetching CIBIL score with token...");
    const response = await fetch('http://172.17.254.21:8005/calculate-cibil-score/', { // backend proxy route
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ panNumber: customer.panNumber })
    });

    const data: CibilScoreResponse = await response.json();
    console.log("CIBIL score response:", data);

    if (data.success) {
      setCibilScore(data.cibil_score);
      setCibilCustomerName(data.customer_name);
      setCibilLastUpdated(new Date(data.calculated_at).toLocaleString());
    } else {
      setCibilError('Failed to fetch CIBIL score');
    }

  } catch (err: any) {
    console.error('Error fetching CIBIL score:', err);
    setCibilError(err.message || 'Unable to connect to CIBIL service');
  } finally {
    setCibilLoading(false);
  }
};


  // Fetch CIBIL score on component mount
  useEffect(() => {
    fetchCibilScore();
  }, [customer.panNumber]);

  const customerCreditProfile = {
    cibilScore: cibilScore || 0,  // Mock CIBIL score
    annualIncome: 600000, // Mock annual income (6 lakhs)
    hasExistingLoans: false,
    creditHistory: 'good'
  };
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'text-green-600 bg-green-100';
      case 'rejected': return 'text-red-600 bg-red-100';
      case 'under_review': return 'text-yellow-600 bg-yellow-100';
      default: return 'text-blue-600 bg-blue-100';
    }
  };
const fetchLoans = async () => {
  try {
    const token =""; // or however you store it
    const res = await fetch(`http://localhost:5000/api/loans/customer/${customer.id}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    setLoans(Array.isArray(data) ? data : []);
  } catch (err) {
    console.error("Error fetching loans:", err);
  }
};


useEffect(() => {
  const fetchLoans = async () => {
    const res = await fetch(`http://localhost:5000/api/loans?customerId=${customer.id}`);
    const data = await res.json();
    setLoans(data);
  };
  fetchLoans();
}, [customer.id]);

  // Get applications using customer.id instead of user?.id
  // const applications = JSON.parse(localStorage.getItem('loan_applications') || '[]')
  //   .filter((app: any) => app.customerId === customer.id);

  // Mock customer credit profile - in real app this would come from credit bureau

const [statementData, setStatementData] = useState<any>(null);

const generateStatement = async () => {
  setLoading(true);
  setError('');
  setStatementData(null);

  try {
    const res = await fetch('http://10.34.93.133:5000/api/bank-statement/pdf-base64', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        account_number: accountNumber,
        from_date: fromDate,
        to_date: toDate
      })
    });

    if (!res.ok) throw new Error(`API error ${res.status}`);

    const data = await res.json();

    // If API returns JSON directly
    if (data?.statement) {
      setStatementData(data.statement);
      return;
    }

    // If JSON is in base64
    if (data?.json_base64) {
      const jsonString = atob(data.json_base64);
      const statement = JSON.parse(jsonString);
      setStatementData(statement);
      return;
    }

    throw new Error(data?.error || 'No usable payload returned');
  } catch (e: any) {
    setError(e.message || 'Failed to generate statement');
  } finally {
    setLoading(false);
  }
};

  // Define loan types based on account type and eligibility
  const loanTypes: LoanType[] = [
    {
      id: 'personal',
      name: 'Personal Loan',
      description: 'Quick personal loans for immediate needs',
      icon: User,
      minIncome: 300000, // 3 lakhs
      minCibilScore: 500,
      accountTypes: ['savings', 'salary'],
      interestRate: '10.5% - 18%',
      maxAmount: '₹10,00,000',
      tenure: '12 to 60 months',
      features: ['No collateral required', 'Quick processing', 'Flexible repayment', 'Digital application']
    },
    {
      id: 'home',
      name: 'Home Loan',
      description: 'Finance your dream home with competitive rates',
      icon: Home,
      minIncome: 400000, // 4 lakhs
      minCibilScore: 400,
      accountTypes: ['savings', 'salary', 'current'],
      interestRate: '8.5% - 11%',
      maxAmount: '₹5,00,00,000',
      tenure: '10 to 30 years',
      features: ['Tax benefits', 'Low interest rates', 'Long tenure', 'Property insurance included']
    },
    {
      id: 'business',
      name: 'Business Loan',
      description: 'Grow your business with working capital',
      icon: Briefcase,
      minIncome: 500000, // 5 lakhs
      minCibilScore: 300,
      accountTypes: ['current'],
      interestRate: '11% - 16%',
      maxAmount: '₹50,00,000',
      tenure: '12 to 84 months',
      features: ['Working capital', 'Equipment financing', 'Fast approval', 'Minimal documentation']
    },
    {
      id: 'car',
      name: 'Car Loan',
      description: 'Drive your dream car today',
      icon: Car,
      minIncome: 250000, // 2.5 lakhs
      minCibilScore: 450,
      accountTypes: ['savings', 'salary', 'current'],
      interestRate: '7.5% - 12%',
      maxAmount: '₹1,00,00,000',
      tenure: '12 to 84 months',
      features: ['Up to 90% financing', 'New & used cars', 'Insurance included', 'Easy EMI']
    },
    // {
    //   id: 'education',
    //   name: 'Education Loan',
    //   description: 'Invest in your future with education financing',
    //   icon: GraduationCap,
    //   minIncome: 200000, // 2 lakhs (for co-applicant)
    //   minCibilScore: 350,
    //   accountTypes: ['savings', 'salary'],
    //   interestRate: '9% - 13%',
    //   maxAmount: '₹1,50,00,000',
    //   tenure: '5 to 15 years',
    //   features: ['No collateral up to 7.5L', 'Moratorium period', 'Tax benefits', 'Study abroad coverage']
    // }
  ];

  // Check loan eligibility
  const checkLoanEligibility = (loanType: LoanType) => {
    const issues = [];
    
    if (customerCreditProfile.annualIncome < 100000) {
      issues.push('Annual income must be more than ₹1,00,000');
    }
    
    if (customerCreditProfile.annualIncome < loanType.minIncome) {
      issues.push(`Minimum annual income required: ₹${(loanType.minIncome / 100000).toFixed(1)} lakhs`);
    }
    
     if (!cibilScore) {
      issues.push('CIBIL score not available');
    } else if (customerCreditProfile.cibilScore < loanType.minCibilScore) {
      issues.push(`Minimum CIBIL score required: ${loanType.minCibilScore} (Your score: ${customerCreditProfile.cibilScore})`);
    }
    
    if (!loanType.accountTypes.some(type => accountTypes.includes(type))) {
      issues.push(`Required account type: ${loanType.accountTypes.join(' or ')}`);
    }
    
    if (!customerKYC || customerKYC.verificationStatus !== 'verified') {
      issues.push('KYC verification required');
    }

    return {
      eligible: issues.length === 0,
      issues
    };
  };

  // Get eligible loans
  const eligibleLoans = loanTypes.filter(loan => checkLoanEligibility(loan).eligible);
  const ineligibleLoans = loanTypes.filter(loan => !checkLoanEligibility(loan).eligible);

  // Debug information
  const debugInfo = {
    customerId: customer.id,
    customerPAN: customer.panNumber,
    totalKYCRecords: kycRecords.length,
    customerKYCExists: !!customerKYC,
    customerKYCId: customerKYC?.id,
    linkedBankIds: customerKYC?.linkedBanks || [],
    totalBanks: banks.length,
    associatedBanksCount: associatedBanks.length,
    totalCustomerAccounts: customerAccounts.length,
    validAccountsCount: validCustomerAccounts.length,
    allBankIds: banks.map(b => b.id),
    accountBankIds: customerAccounts.map(acc => acc.bankId)
  };

  const getBankName = (bankId: string) => {
    const bank = banks.find(b => b.id === bankId);
    return bank ? bank.name : 'Unknown Bank';
  };

  const getBranchName = (branchId: string) => {
    const branch = branches.find(b => b.id === branchId);
    return branch ? branch.name : 'Unknown Branch';
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedAccount && amount && parseFloat(amount) > 0) {
      await onDeposit(selectedAccount, parseFloat(amount), description || 'Cash Deposit');
      setAmount('');
      setDescription('');
      setSelectedAccount('');
    }
  };


  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedAccount && amount && parseFloat(amount) > 0) {
      // Check eligibility first
      const eligibility = await onCheckWithdrawEligibility(customer.id, parseFloat(amount));
      setWithdrawEligibility(eligibility);
      
      if (eligibility.eligible) {
        await onWithdraw(selectedAccount, parseFloat(amount), description || 'Cash Withdrawal');
        setAmount('');
        setDescription('');
        setSelectedAccount('');
        setWithdrawEligibility(null);
      }
    }
  };


  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedAccount && toAccount && amount && parseFloat(amount) > 0) {
      const fromAccount = validCustomerAccounts.find(acc => acc.id === selectedAccount);
      if (fromAccount && fromAccount.balance >= parseFloat(amount)) {
        await onTransfer(selectedAccount, toAccount, parseFloat(amount), description || 'Fund Transfer');
        setAmount('');
        setDescription('');
        setSelectedAccount('');
        setToAccount('');
      } else {
        alert('Insufficient balance!');
      }
    }
  };




  const tabs = [
    { id: 'overview' as const, label: 'Account Overview', icon: User },
    { id: 'credit' as const, label: 'Credit', icon: CreditCard },
    { id: 'debit' as const, label: 'debit', icon: CreditCard },
    { id: 'transfer' as const, label: 'Transfer', icon: ArrowUpDown },
    { id: 'loans' as const, label: 'Loans', icon: PiggyBank },
    { id: 'statement' as const, label: 'PayGate Statement', icon: Receipt },
    { id: 'statement(BANK)' as const, label: 'Bank Statement', icon: FileText },
    { id: 'accountStatement' as const, label: 'Account Statement', icon: Receipt }
  ];

    const loanTabs = [
    { id: 'eligibility', label: 'Check Eligibility', icon: TrendingUp },
    { id: 'apply', label: 'Apply for Loan', icon: FileText },
    { id: 'status', label: 'Application Status', icon: Clock }
  ];

    useEffect(() => {
    const fetchApplications = async () => {
      try {
        const res = await fetch(`http://localhost:5000/api/loans?customerId=${customer.id}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3NTUwODkxOTcsImV4cCI6MTc1NTA5Mjc5N30.maobtctTPin5n6DJp3BhufysH2NDciGiopoCbfSCK-q_2Jc3zJlCH8dflaIa5TQDGEIhfMfXpWmtUU_P7qPUyzR1US43eJRCt4CZEvGnRA50O3reaORhlnE3mDWeWV8D9aNpEVhHpTV3wm5TDykCkWRGOQUy5aAwMRh9s_7AAr9lSNhRZKVj6WmXH7lxJfemo3G_TM2a-YRJelkjBewFqfzdi0YoZrbAu_JYM9v1Q8HVitWIfGkNnxViC0DjFaDzh18MbbwJOV1MHO6tyNDWZWGvQWSOszxFbp_3GQ30hqyUc4O6Y72lqwUYHWjYJoBfkx2pVu6Hs3JfEO-SUuomdA'}`,
          },
        });

        if (res.ok) {
          const data = await res.json();
          setApplications(Array.isArray(data) ? data : []);
        } else {
          console.error('Failed to fetch applications:', res.status, res.statusText);
          setApplications([]);
        }
      } catch (error) {
        console.error("Failed to fetch loan applications:", error);
        setApplications([]);
      } finally {
        setLoadingApplications(false);
      }
    };

    fetchApplications();
  }, [customer.id]);


  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <CreditCard className="h-6 w-6 text-green-600" />
              <h1 className="text-2xl font-bold text-gray-800">Customer Portal</h1>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-sm text-gray-600">Welcome back,</p>
                <p className="font-semibold text-gray-800">{customer.firstName} {customer.lastName}</p>
                <p className="text-xs text-gray-500">PAN: {customer.panNumber}</p>
              </div>
              <button
                onClick={() => setShowDebugInfo(!showDebugInfo)}
                className="flex items-center gap-2 px-3 py-1 bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200 transition-colors text-sm"
              >
                <Info className="h-4 w-4" />
                Debug
              </button>
              <button
                onClick={onLogout}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        {/* Debug Information */}
        {showDebugInfo && (
          <div className="bg-gray-900 text-green-400 rounded-lg p-6 mb-8 font-mono text-sm">
            <h3 className="text-white font-bold mb-4">🔍 Debug Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h4 className="text-yellow-400 font-semibold mb-2">Customer Info:</h4>
                <p>Customer ID: {debugInfo.customerId}</p>
                <p>PAN Number: {debugInfo.customerPAN}</p>
                <p>KYC Record Exists: {debugInfo.customerKYCExists ? '✅ Yes' : '❌ No'}</p>
                {debugInfo.customerKYCId && <p>KYC ID: {debugInfo.customerKYCId}</p>}
              </div>
              <div>
                <h4 className="text-yellow-400 font-semibold mb-2">Credit Profile:</h4>
                <p>CIBIL Score: {cibilLoading ? '⏳ Loading...' : cibilError ? '❌ Error' : cibilScore ? `✅ ${cibilScore}` : '❓ Unknown'}</p>
                <p>Annual Income: ₹{customerCreditProfile.annualIncome.toLocaleString()}</p>
                <p>Credit History: {customerCreditProfile.creditHistory}</p>
                <p>Has Business A/c: {hasBusinessAccount ? '✅ Yes' : '❌ No'}</p>
                {cibilLastUpdated && <p>CIBIL Updated: {cibilLastUpdated}</p>}
                {cibilCustomerName && <p>CIBIL Name: {cibilCustomerName}</p>}
              </div>
              <div>
                <h4 className="text-yellow-400 font-semibold mb-2">Bank Association:</h4>
                <p>Total Banks: {debugInfo.totalBanks}</p>
                <p>Linked Bank IDs: [{debugInfo.linkedBankIds.join(', ')}]</p>
                <p>Associated Banks: {debugInfo.associatedBanksCount}</p>
                <p>All Bank IDs: [{debugInfo.allBankIds.join(', ')}]</p>
              </div>
              <div>
                <h4 className="text-yellow-400 font-semibold mb-2">Account Info:</h4>
                <p>Total Customer Accounts: {debugInfo.totalCustomerAccounts}</p>
                <p>Valid Accounts (in linked banks): {debugInfo.validAccountsCount}</p>
                <p>Account Bank IDs: [{debugInfo.accountBankIds.join(', ')}]</p>
              </div>
              <div className="mt-4 p-4 bg-purple-900 rounded">
              <h4 className="text-purple-400 font-semibold mb-2">Loan Eligibility Summary:</h4>
              <p>Eligible Loans: {eligibleLoans.length} out of {loanTypes.length}</p>
              <p>Income Requirement Met: {customerCreditProfile.annualIncome >= 100000 ? '✅ Yes' : '❌ No'}</p>
              <p>KYC Verified: {customerKYC?.verificationStatus === 'verified' ? '✅ Yes' : '❌ No'}</p>
              <p>CIBIL Score Available: {cibilScore ? '✅ Yes' : '❌ No'}</p>
            </div>
              <div>
                <h4 className="text-yellow-400 font-semibold mb-2">System Data:</h4>
                <p>Total KYC Records: {debugInfo.totalKYCRecords}</p>
                <p>Available Branches: {associatedBranches.length}</p>
              </div>
            </div>
          </div>
        )}

        {/* KYC Status & Associated Banks */}
        {customerKYC ? (
          <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle className="h-6 w-6 text-green-600" />
              <h3 className="text-lg font-semibold text-gray-800">Banking Network Access</h3>
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                customerKYC.verificationStatus === 'verified' 
                  ? 'bg-green-100 text-green-800' 
                  : customerKYC.verificationStatus === 'pending'
                  ? 'bg-yellow-100 text-yellow-800'
                  : 'bg-red-100 text-red-800'
              }`}>
                KYC {customerKYC.verificationStatus}
              </span>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h4 className="font-medium text-gray-700 mb-3">Associated Banks ({associatedBanks.length})</h4>
                <div className="space-y-2">
                  {associatedBanks.map(bank => (
                    <div key={bank.id} className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <Building2 className="h-5 w-5 text-blue-600" />
                      <div>
                        <p className="font-medium text-blue-800">{bank.name}</p>
                        <p className="text-sm text-blue-600">Code: {bank.code}</p>
                      </div>
                    </div>
                  ))}
                  {associatedBanks.length === 0 && (
                    <div className="p-3 bg-yellow-50 rounded-lg border border-yellow-200">
                      <p className="text-yellow-800 text-sm">⚠️ No banks linked to your KYC profile</p>
                      <p className="text-yellow-700 text-xs mt-1">Contact admin to link banks to your PAN: {customer.panNumber}</p>
                    </div>
                  )}
                </div>
              </div>
              
              <div>
                <h4 className="font-medium text-gray-700 mb-3">Available Branches ({associatedBranches.length})</h4>
                <div className="space-y-2 max-h-32 overflow-y-auto">
                  {associatedBranches.map(branch => (
                    <div key={branch.id} className="flex items-center gap-3 p-2 bg-green-50 rounded-lg border border-green-200">
                      <MapPin className="h-4 w-4 text-green-600" />
                      <div>
                        <p className="text-sm font-medium text-green-800">{branch.name}</p>
                        <p className="text-xs text-green-600">{getBankName(branch.bankId)}</p>
                      </div>
                    </div>
                  ))}
                  {associatedBranches.length === 0 && (
                    <p className="text-gray-500 text-sm">No branches available</p>
                  )}
                </div>
              </div>
              <div>
                <h4 className="font-medium text-gray-700 mb-3">Credit Profile</h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-2 bg-purple-50 rounded-lg border border-purple-200">
                    <span className="text-sm text-purple-700">CIBIL Score</span>
                    <span className={`font-bold text-sm ${customerCreditProfile.cibilScore >= 500 ? 'text-green-600' : customerCreditProfile.cibilScore >= 300 ? 'text-yellow-600' : 'text-red-600'}`}>
                      {customerCreditProfile.cibilScore}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 bg-purple-50 rounded-lg border border-purple-200">
                    <span className="text-sm text-purple-700">Annual Income</span>
                    <span className="font-bold text-sm text-purple-800">₹{(customerCreditProfile.annualIncome / 100000).toFixed(1)}L</span>
                  </div>
                  {/* <div className="flex items-center justify-between p-2 bg-purple-50 rounded-lg border border-purple-200">
                    <span className="text-sm text-purple-700">Account Type</span>
                    <span className="font-bold text-sm text-purple-800">{hasBusinessAccount ? 'Business' : 'Retail'}</span>
                  </div> */}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 mb-8">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-6 w-6 text-yellow-600" />
              <div>
                <h3 className="font-semibold text-yellow-800">KYC Verification Required</h3>
                <p className="text-yellow-700">No KYC record found for PAN: {customer.panNumber}</p>
                <p className="text-yellow-600 text-sm mt-1">Please contact admin to create your KYC profile and link banks.</p>
              </div>
            </div>
          </div>
        )}

        {/* Account Creation Notice */}
        {customerKYC && associatedBanks.length > 0 && validCustomerAccounts.length === 0 && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-6 mb-8">
            <div className="flex items-center gap-3">
              <Plus className="h-6 w-6 text-orange-600" />
              <div>
                <h3 className="font-semibold text-orange-800">No Accounts Found</h3>
                <p className="text-orange-700">You have {associatedBanks.length} banks linked but no accounts created yet.</p>
                <p className="text-orange-600 text-sm mt-1">
                  Contact admin to create accounts in: {associatedBanks.map(b => b.name).join(', ')}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center gap-3">
              <DollarSign className="h-8 w-8 text-green-600" />
              <div>
                <p className="text-sm text-gray-600">Total Balance</p>
                <p className="text-2xl font-bold text-green-600">₹{totalBalance.toLocaleString()}</p>
                <p className="text-xs text-gray-500">From {validCustomerAccounts.length} valid accounts</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center gap-3">
              <CreditCard className="h-8 w-8 text-blue-600" />
              <div>
                <p className="text-sm text-gray-600">Valid Accounts</p>
                <p className="text-2xl font-bold text-blue-600">{validCustomerAccounts.length}</p>
                <p className="text-xs text-gray-500">Out of {customerAccounts.length} total</p>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center gap-3">
              <Receipt className="h-8 w-8 text-purple-600" />
              <div>
                <p className="text-sm text-gray-600">Recent Transactions</p>
                <p className="text-2xl font-bold text-purple-600">{customerTransactions.slice(0, 10).length}</p>
              </div>
            </div>
          </div>
           <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center gap-3">
              <div>
                <p className="text-sm text-gray-600">Loan Eligibility</p>
                <p className="text-2xl font-bold text-orange-600">{eligibleLoans.length}/{loanTypes.length}</p>
                <p className="text-xs text-gray-500">Products available</p>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-200">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-t-lg font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-green-600 text-white border-b-2 border-green-600'
                    : 'text-gray-600 hover:text-green-600 hover:bg-gray-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="bg-white rounded-lg shadow-lg p-6">
          {/* Account Overview */}
          {activeTab === 'overview' && (
            <div>
              <h3 className="text-lg font-semibold mb-6">Account Overview</h3>
              <div className="space-y-4">
                {validCustomerAccounts.map(account => (
                  <div key={account.id} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div>
                        <h4 className="font-semibold text-gray-800">Account: {account.accountNumber}</h4>
                        <p className="text-sm text-gray-600 capitalize">{account.accountType.replace('_', ' ')}</p>
                        <p className="text-xs text-blue-600">Customer A/c: {customer.accountNumber}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Bank</p>
                        <p className="font-medium text-gray-800">{getBankName(account.bankId)}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Balance</p>
                        <p className="font-bold text-green-600 text-lg">₹{account.balance.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Status</p>
                        <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${
                          account.status === 'active'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {account.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
                {validCustomerAccounts.length === 0 && (
                  <div className="text-center py-8">
                    <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No Valid Accounts</h3>
                    <p className="text-gray-500">No accounts found in your linked banks.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Statement Tab */}
          {activeTab === 'statement' && (
            <StatementComponent 
              validCustomerAccounts={validCustomerAccounts} 
              getBankName={getBankName} 
            />
          )}

          {/* Credit/Debit Operations */}
          {activeTab === 'credit-debit' && (
            <div>
              <h3 className="text-lg font-semibold mb-6">Credit/Debit Operations</h3>
              
              {validCustomerAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Valid Accounts</h3>
                  <p className="text-gray-500">You need valid accounts to perform credit/debit operations.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Deposit Form */}
                  <div className="bg-green-50 rounded-lg p-6 border border-green-200">
                    <h4 className="font-semibold text-green-800 mb-4 flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Deposit Money
                    </h4>
                    <form onSubmit={handleDeposit} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Account
                        </label>
                        <select
                          value={selectedAccount}
                          onChange={(e) => setSelectedAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          required
                        >
                          <option value="">Choose account...</option>
                          {validCustomerAccounts.map(account => (
                            <option key={account.id} value={account.id}>
                              {account.accountNumber} - {getBankName(account.bankId)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          placeholder="Cash deposit"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 transition-colors font-medium"
                      >
                        Deposit Money
                      </button>
                    </form>
                  </div>

                  {/* Withdraw Form */}
                  <div className="bg-red-50 rounded-lg p-6 border border-red-200">
                    <h4 className="font-semibold text-red-800 mb-4 flex items-center gap-2">
                      <TrendingDown className="h-5 w-5" />
                      Withdraw Money
                    </h4>
                    <form onSubmit={handleWithdraw} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Account
                        </label>
                        <select
                          value={selectedAccount}
                          onChange={(e) => setSelectedAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
                          required
                        >
                          <option value="">Choose account...</option>
                          {validCustomerAccounts.map(account => (
                            <option key={account.id} value={account.id}>
                              {account.accountNumber} - {getBankName(account.bankId)} (₹{account.balance.toLocaleString()})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
                          placeholder="Cash withdrawal"
                        />
                      </div>
                      
                      {withdrawEligibility && !withdrawEligibility.eligible && (
                        <div className="bg-red-100 border border-red-200 rounded-lg p-3">
                          <p className="text-red-800 text-sm">{withdrawEligibility.message}</p>
                        </div>
                      )}
                      
                      <button
                        type="submit"
                        className="w-full bg-red-600 text-white py-2 px-4 rounded-lg hover:bg-red-700 transition-colors font-medium"
                      >
                        Withdraw Money
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}


          {/* Credit Operations */}
          {activeTab === 'credit' && (
            <div>
              <h3 className="text-lg font-semibold mb-6">Credit Operations</h3>
              
              {validCustomerAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Valid Accounts</h3>
                  <p className="text-gray-500">You need valid accounts to perform credit operations.</p>
                </div>
              ) : (
                <div className="max-w-md mx-auto">
                  <div className="bg-green-50 rounded-lg p-6 border border-green-200">
                    <h4 className="font-semibold text-green-800 mb-4 flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Deposit Money
                    </h4>
                    <form onSubmit={handleDeposit} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Account
                        </label>
                        <select
                          value={selectedAccount}
                          onChange={(e) => setSelectedAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          required
                        >
                          <option value="">Choose account...</option>
                          {validCustomerAccounts.map(account => (
                            <option key={account.id} value={account.id}>
                              {account.accountNumber} - {getBankName(account.bankId)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                          placeholder="Cash deposit"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 transition-colors font-medium"
                      >
                        Deposit Money
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Debit Operations */}
          {activeTab === 'debit' && (
            <div>
              <h3 className="text-lg font-semibold mb-6">Debit Operations</h3>
              
              {validCustomerAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Valid Accounts</h3>
                  <p className="text-gray-500">You need valid accounts to perform debit operations.</p>
                </div>
              ) : (
                <div className="max-w-md mx-auto">
                  <div className="bg-red-50 rounded-lg p-6 border border-red-200">
                    <h4 className="font-semibold text-red-800 mb-4 flex items-center gap-2">
                      <TrendingDown className="h-5 w-5" />
                      Withdraw Money
                    </h4>
                    <form onSubmit={handleWithdraw} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Select Account
                        </label>
                        <select
                          value={selectedAccount}
                          onChange={(e) => setSelectedAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
                          required
                        >
                          <option value="">Choose account...</option>
                          {validCustomerAccounts.map(account => (
                            <option key={account.id} value={account.id}>
                              {account.accountNumber} - {getBankName(account.bankId)} (₹{account.balance.toLocaleString()})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500"
                          placeholder="Cash withdrawal"
                        />
                      </div>
                      
                      {withdrawEligibility && !withdrawEligibility.eligible && (
                        <div className="bg-red-100 border border-red-200 rounded-lg p-3">
                          <p className="text-red-800 text-sm">{withdrawEligibility.message}</p>
                        </div>
                      )}
                      
                      <button
                        type="submit"
                        className="w-full bg-red-600 text-white py-2 px-4 rounded-lg hover:bg-red-700 transition-colors font-medium"
                      >
                        Withdraw Money
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
          {/* Transfer Operations */}

           {activeTab === 'transfer' && (
            <div>
              <h3 className="text-lg font-semibold mb-6">Fund Transfer</h3>
              
              {validCustomerAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Valid Accounts</h3>
                  <p className="text-gray-500">You need valid accounts to perform transfers.</p>
                </div>
              ) : (
                <div className="max-w-md mx-auto">
                  <div className="bg-blue-50 rounded-lg p-6 border border-blue-200">
                    <h4 className="font-semibold text-blue-800 mb-4 flex items-center gap-2">
                      <ArrowUpDown className="h-5 w-5" />
                      Transfer Funds
                    </h4>
                    <form onSubmit={handleTransfer} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          From Account
                        </label>
                        <select
                          value={selectedAccount}
                          onChange={(e) => setSelectedAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          required
                        >
                          <option value="">Choose source account...</option>
                          {validCustomerAccounts.map(account => (
                            <option key={account.id} value={account.id}>
                              {account.accountNumber} - {getBankName(account.bankId)} (₹{account.balance.toLocaleString()})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          To Account
                        </label>
                        <input
                          type="text"
                          value={toAccount}
                          onChange={(e) => setToAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter destination account number"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          placeholder="Fund transfer"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors font-medium"
                      >
                        Transfer Funds
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* {activeTab === 'transfer' && (
            <div>
              <h3 className="text-lg font-semibold mb-6">Fund Transfer</h3>
              
              {validCustomerAccounts.length === 0 ? (
                <div className="text-center py-8">
                  <AlertCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Valid Accounts</h3>
                  <p className="text-gray-500">You need valid accounts to perform transfers.</p>
                </div>
              ) : (
                <div className="max-w-md mx-auto">
                  <div className="bg-blue-50 rounded-lg p-6 border border-blue-200">
                    <h4 className="font-semibold text-blue-800 mb-4 flex items-center gap-2">
                      <ArrowUpDown className="h-5 w-5" />
                      Transfer Funds
                    </h4>
                    <form onSubmit={handleTransfer} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          From Account
                        </label>
                        <select
                          value={selectedAccount}
                          onChange={(e) => setSelectedAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          required
                        >
                          <option value="">Choose source account...</option>
                          {validCustomerAccounts.map(account => (
                            <option key={account.id} value={account.id}>
                              {account.accountNumber} - {getBankName(account.bankId)} (₹{account.balance.toLocaleString()})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          To Account
                        </label>
                        <input
                          type="text"
                          value={toAccount}
                          onChange={(e) => setToAccount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter destination account number"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Amount (₹)
                        </label>
                        <input
                          type="number"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          min="1"
                          step="0.01"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Description (Optional)
                        </label>
                        <input
                          type="text"
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          placeholder="Fund transfer"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors font-medium"
                      >
                        Transfer Funds
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )} */}
        {/* </div>
      </div>
    </div> */}
  {/* );
} */}

{activeTab === 'loans' && (
            <div className="min-h-screen bg-gray-50">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <div className="mb-8">
                  <h1 className="text-3xl font-bold text-gray-900">Welcome back, {customer.firstName} {customer.lastName}!</h1>
                  <p className="text-gray-600 mt-2">Manage your loans and check eligibility for new ones</p>
                </div>

                {/* Quick Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                  <div className="bg-white rounded-lg shadow-sm p-6">
                    <div className="flex items-center gap-3">
                      <div className="bg-blue-100 p-3 rounded-lg">
                        <CreditCard className="h-6 w-6 text-blue-600" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">Active Applications</h3>
                        <p className="text-2xl font-bold text-blue-600">{applications.length}</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg shadow-sm p-6">
                    <div className="flex items-center gap-3">
                      <div className="bg-green-100 p-3 rounded-lg">
                        <TrendingUp className="h-6 w-6 text-green-600" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">Credit Score</h3>
                        <p className="text-2xl font-bold text-green-600">{customerCreditProfile.cibilScore}</p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg shadow-sm p-6">
                    <div className="flex items-center gap-3">
                      <div className="bg-purple-100 p-3 rounded-lg">
                        <FileText className="h-6 w-6 text-purple-600" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">Approved Loans</h3>
                        <p className="text-2xl font-bold text-purple-600">
                          {applications.filter((app: any) => app.status === 'approved').length}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tab Navigation */}
                <div className="bg-white rounded-lg shadow-sm mb-6">
                  <div className="border-b border-gray-200">
                    <nav className="flex space-x-8 px-6">
                      {loanTabs.map((tab) => {
                        const Icon = tab.icon;
                        return (
                          <button
                            key={tab.id}
                            onClick={() => setActivesTab(tab.id as any)}
                            className={`flex items-center gap-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors duration-200 ${
                              activesTab === tab.id
                                ? 'border-blue-500 text-blue-600'
                                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            {tab.label}
                          </button>
                        );
                      })}
                    </nav>
                  </div>
                </div>

                {/* Tab Content */}
                <div className="min-h-96">
                  {activesTab === 'eligibility' && <LoanEligibility customer={customer} cibilScore={cibilScore} />}
                  {activesTab === 'apply' &&  <LoanApplicationForm customer={customer} onLoanSubmitted={fetchLoans} />}
          {activesTab === "status" && (
  <div className="p-4 bg-white rounded-lg shadow">
    <h2 className="text-lg font-semibold mb-4">Loan Applications Status</h2>
    {loadingApplications ? (
      <p>Loading...</p>
    ) : applications.length > 0 ? (
      applications.map(app => (
        <div
          key={app.id}
          className="flex justify-between items-center p-3 border-b last:border-b-0"
        >
          <div>
            <p className="font-medium">{app.loanProductName}</p>
            <p className="text-sm text-gray-500">{app.purpose}</p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-sm font-medium ${
              app.status === "approved"
                ? "bg-green-100 text-green-700"
                : app.status === "rejected"
                ? "bg-red-100 text-red-700"
                : "bg-yellow-100 text-yellow-700"
            }`}
          >
            {app.status}
          </span>
        </div>
      ))
    ) : (
      <p>No loan applications found.</p>
    )}
  </div>
)}

                </div>
              </div>
            </div>
          )}


          {/* Statement */}
          {activeTab === 'statement(BANK)' && (
            <div>
              <h3 className="text-lg font-semibold mb-6">Transaction Statement(BANK)</h3>
              
              {validCustomerAccounts.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Receipt className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                  <p>No accounts available for statement</p>
                  <p className="text-sm mt-2 text-orange-600">Contact admin to create accounts in your linked banks</p>
                </div>
              ) : (
                <>
                  <div className="max-w-md mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Select Account</label>
                    <select
                      value={selectedAccount}
                      onChange={(e) => setSelectedAccount(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="">Choose account</option>
                      {validCustomerAccounts.map(account => (
                        <option key={account.id} value={account.id}>
                          {account.accountNumber} - {getBankName(account.bankId)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedAccount && (
                    <div className="space-y-4">
                      {customerTransactions
                        .filter(t => t.accountId === selectedAccount)
                        .slice(0, 20)
                        .map(transaction => {
                          const account = validCustomerAccounts.find(acc => acc.id === transaction.accountId);
                          return (
                            <div key={transaction.id} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                              <div className="flex justify-between items-center">
                                <div>
                                  <p className="font-medium text-gray-800">{transaction.description}</p>
                                  <p className="text-sm text-gray-600">
                                    Account: {account?.accountNumber} | {new Date(transaction.createdAt).toLocaleString()}
                                  </p>
                                  <p className="text-xs text-gray-500">Ref: {transaction.referenceNumber}</p>
                                </div>
                                <div className="text-right">
                                  <p className={`font-semibold ${
                                    transaction.type === 'deposit' || transaction.type === 'transfer_in' 
                                      ? 'text-green-600' 
                                      : 'text-red-600'
                                  }`}>
                                    {transaction.type === 'deposit' || transaction.type === 'transfer_in' ? '+' : '-'}
                                    ₹{transaction.amount.toLocaleString()}
                                  </p>
                                  <p className="text-sm text-gray-600">Balance: ₹{transaction.balance.toLocaleString()}</p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      {customerTransactions.filter(t => t.accountId === selectedAccount).length === 0 && (
                        <div className="text-center py-8 text-gray-500">
                          No transactions found for this account </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
{/* Account Statement Tab - Add this section to replace the existing accountStatement content */}
{activeTab === 'accountStatement' && (
  <div>
    <h3 className="text-lg font-semibold mb-6">Bank Statement Generator</h3>
    
    {/* Form Section */}
    <div className="bg-white rounded-lg shadow p-6 mb-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Bank
          </label>
          <select
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select Bank</option>
            {associatedBanks.map(b => (
              <option key={b.id} value={b.code}>{b.name}</option>
            ))}
          </select>
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Account Number
          </label>
          <input
            type="text"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            placeholder="Enter account number"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
      
      <button
        onClick={generateStatement}
        disabled={loading || !bank || !accountNumber || !fromDate || !toDate}
        className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
      >
        {loading ? 'Generating...' : 'Generate Statement'}
      </button>
      
      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-800 text-sm">{error}</p>
        </div>
      )}
    </div>

    {/* Statement Display Section */}
    {statementData ? (
      <div className="space-y-6">
        {/* Account Info */}
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-lg font-semibold mb-4">Account Information</h3>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <p><strong>Customer Name:</strong> {statementData.customer_details?.customer_name || 'N/A'}</p>
            <p><strong>Account Number:</strong> {statementData.customer_details?.account_number || 'N/A'}</p>
            <p><strong>Account Type:</strong> {statementData.customer_details?.account_type || 'N/A'}</p>
            <p><strong>Statement Period:</strong> 
              {statementData.statement_period?.from_date_formatted} to {statementData.statement_period?.to_date_formatted}
            </p>
          </div>
        </div>

        {/* Account Summary */}
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-lg font-semibold mb-4">Account Summary</h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="p-3 bg-gray-50 rounded">
              <p className="text-xs text-gray-500">Opening Balance</p>
              <p className="font-bold">₹{statementData.account_summary?.opening_balance || 0}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded">
              <p className="text-xs text-gray-500">Closing Balance</p>
              <p className="font-bold">₹{statementData.account_summary?.closing_balance || 0}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded">
              <p className="text-xs text-gray-500">Total Credits</p>
              <p className="font-bold text-green-600">₹{statementData.account_summary?.total_credits || 0}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded">
              <p className="text-xs text-gray-500">Total Debits</p>
              <p className="font-bold text-red-600">₹{statementData.account_summary?.total_debits || 0}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded">
              <p className="text-xs text-gray-500">Net Change</p>
              <p className="font-bold">{statementData.account_summary?.net_change || 0}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded">
              <p className="text-xs text-gray-500">Total Transactions</p>
              <p className="font-bold">{statementData.account_summary?.transaction_count || 0}</p>
            </div>
          </div>
        </div>

        {/* Transactions */}
        <div className="bg-white rounded-lg shadow p-4 overflow-x-auto">
          <h3 className="text-lg font-semibold mb-4">Transaction Details</h3>
          {statementData.transactions?.length > 0 ? (
            <table className="w-full border border-gray-200 text-sm">
              <thead className="bg-gray-100 text-gray-700">
                <tr>
                  <th className="px-3 py-2 border">Date</th>
                  <th className="px-3 py-2 border">Time</th>
                  <th className="px-3 py-2 border">Description</th>
                  <th className="px-3 py-2 border">Reference</th>
                  <th className="px-3 py-2 border text-red-600">Debit</th>
                  <th className="px-3 py-2 border text-green-600">Credit</th>
                  <th className="px-3 py-2 border">Balance</th>
                </tr>
              </thead>
              <tbody>
                {statementData.transactions.map((t: any, i: number) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-3 py-2 border">{t.date || 'N/A'}</td>
                    <td className="px-3 py-2 border">{t.time || 'N/A'}</td>
                    <td className="px-3 py-2 border">{t.description || 'N/A'}</td>
                    <td className="px-3 py-2 border">{t.reference_no || 'N/A'}</td>
                    <td className="px-3 py-2 border text-red-600">{t.debit ? `₹${t.debit}` : '—'}</td>
                    <td className="px-3 py-2 border text-green-600">{t.credit ? `₹${t.credit}` : '—'}</td>
                    <td className="px-3 py-2 border">{t.balance ? `₹${t.balance}` : 'N/A'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-gray-500">No transactions found for the selected period.</p>
          )}
        </div>
      </div>
    ) : (
      <div className="text-center py-12 bg-gray-50 rounded-lg">
        <FileText className="h-16 w-16 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-900 mb-2">No Statement Generated</h3>
        <p className="text-gray-500">Please fill in the form above and click "Generate Statement" to view your account statement.</p>
      </div>
    )}
  </div>
)}
</div>
</div>
</div>
); }