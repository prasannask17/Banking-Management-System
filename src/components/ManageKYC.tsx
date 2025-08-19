//modified by prasanna-13/08/25
import React, { useState } from 'react';
import { Bank, Customer, KYC } from '../types';

 import { jwtDecode } from 'jwt-decode';
 import jwtEncode from 'jwt-encode';

  const SECRET_KEY = 
"HLMVSD1767HJJJBi864VCEHHGC65676P67HUUIYDTSDUVKVU907784567NXU789IP";

interface ManageKYCProps {
  banks: Bank[];
  customers: Customer[];
  kycRecords: KYC[];
  onAddKYC: (kyc: Omit<KYC, 'id' | 'createdAt'>) => void;
  onUpdateKYC: (id: string, kyc: Omit<KYC, 'id' | 'createdAt'>) => void;
  onDeleteKYC: (id: string) => void;
}

export default function ManageKYC({
  banks,
  customers,
  kycRecords,
  onAddKYC,
  onUpdateKYC,
  onDeleteKYC,
}: ManageKYCProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingKYC, setEditingKYC] = useState<KYC | null>(null);

  const [formData, setFormData] = useState({
    customerId: '',
    panNumber: '',
    linkedBanks: [] as string[],
    documentType: '',
    documentNumber: '',
    documentProof: '',
    verificationStatus: 'pending' as 'pending' | 'verified' | 'rejected',
    issuedDate: '',
    expiryDate: '',
    placeOfIssue: '',
    aadhaarVerified: false,
    aadhaarNumber: '',           // ← MISSING
    documentProofName: '',       // ← MISSING  
    documentMimeType: '',        // ← MISSING
    receivedOTP: null // Add this
  });

  const [docNumError, setDocNumError] = useState<string | null>(null);
  const [aadhaarError, setAadhaarError] = useState<string | null>(null);
  const [isVerifyingAadhaar, setIsVerifyingAadhaar] = useState(false);

  const resetForm = () => {
    setFormData({
      customerId: '',
      panNumber: '',
      linkedBanks: [],
      documentType: '',
      documentNumber: '',
      documentProof: '',
      verificationStatus: 'pending',
      issuedDate: '',
      expiryDate: '',
      placeOfIssue: '',
      aadhaarVerified: false,
      aadhaarNumber: '',           // ← ADD THIS
      documentProofName: '',       // ← ADD THIS
      documentMimeType: '',        // ← ADD THIS
      receivedOTP: null
    });
    setDocNumError(null);
    setAadhaarError(null);
    setEditingKYC(null);
    setIsFormOpen(false);
  };
  const [openPreviewId, setOpenPreviewId] = useState<string | null>(null);

  const [showPreview, setShowPreview] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (docNumError) return;
    if (editingKYC) {
      onUpdateKYC(editingKYC.id, formData);
    } else {
      onAddKYC(formData);
    }
    resetForm();
  };

  const handleEdit = (kyc: KYC) => {
    setEditingKYC(kyc);
    setFormData({
      customerId: kyc.customerId,
      panNumber: kyc.panNumber || '',
      linkedBanks: kyc.linkedBanks,
      documentType: kyc.documentType,
      documentNumber: kyc.documentNumber,
      documentProof: kyc.documentProof || '',
      verificationStatus: kyc.verificationStatus,
      issuedDate: kyc.issuedDate || '',
      expiryDate: kyc.expiryDate || '',
      placeOfIssue: kyc.placeOfIssue || '',
      aadhaarVerified: kyc.aadhaarVerified || false,
    });
    setDocNumError(null);
    setAadhaarError(null);
    setIsFormOpen(true);
  };

  const handleCustomerChange = (customerId: string) => {
    const customer = customers.find(c => c.id === customerId);
    setFormData(f => ({
      ...f,
      customerId,
      panNumber: customer?.panNumber ?? '',
    }));
  };

  const handleBankSelection = (bankId: string, checked: boolean) => {
    const linked = checked
      ? [...formData.linkedBanks, bankId]
      : formData.linkedBanks.filter(id => id !== bankId);
    setFormData(f => ({ ...f, linkedBanks: linked }));
  };

    //   const handleAadhaarChange = (raw: string) => {
    //   // Remove all non-digits and limit to 12 digits
    //   let digits = raw.replace(/\D/g, '').slice(0, 12);
      
    //   // Format with spaces: XXXX XXXX XXXX
    //   const groups = digits.match(/.{1,4}/g) || [];
    //   const formatted = groups.join(' ');
      
    //   setFormData(f => ({ 
    //     ...f, 
    //     aadhaarNumber: formatted,
    //     aadhaarVerified: false // Reset verification status when number changes
    //   }));
      
    //   // Validation
    //   if (digits.length === 12) {
    //     setAadhaarError(/^\d{12}$/.test(digits) ? null : 'Invalid Aadhaar number');
    //   } else if (digits.length > 0) {
    //     setAadhaarError('Aadhaar must be 12 digits');
    //   } else {
    //     setAadhaarError(null);
    //   }
    // };

    // const handleVerifyAadhaar = async () => {
    //   if (!formData.aadhaarNumber || aadhaarError) return;
      
    //   setIsVerifyingAadhaar(true);
      
    //   try {
    //     // Get customer data for verification
    //     const selectedCustomer = customers.find(c => c.id === formData.customerId);
        
    //     if (!selectedCustomer) {
    //       setAadhaarError('Please select a customer first');
    //       setIsVerifyingAadhaar(false);
    //       return;
    //     }

    //     // Prepare verification payload with customer data
    //     const verificationPayload = {
    //       aadhaarNumber: formData.aadhaarNumber.replace(/\s/g, ''), // Remove spaces
    //       customerData: {
    //         panNumber: selectedCustomer.panNumber,
    //         address: selectedCustomer.address,
    //         dateOfBirth: selectedCustomer.dateOfBirth,
    //         firstName: selectedCustomer.firstName,
    //         lastName: selectedCustomer.lastName
    //       }
    //     };

    //     // 🔍 DEBUGGING: Log all the data being sent
    //     console.log('=== AADHAAR VERIFICATION DEBUG ===');
    //     console.log('1. Selected Customer ID:', formData.customerId);
    //     console.log('2. Selected Customer Object:', selectedCustomer);
    //     console.log('3. Aadhaar Number (formatted):', formData.aadhaarNumber);
    //     console.log('4. Aadhaar Number (clean):', formData.aadhaarNumber.replace(/\s/g, ''));
    //     console.log('5. Complete Verification Payload:', JSON.stringify(verificationPayload, null, 2));
    //     console.log('6. Customer PAN:', selectedCustomer.panNumber);
    //     console.log('7. Customer Address:', selectedCustomer.address);
    //     console.log('8. Customer DOB:', selectedCustomer.dateOfBirth);
    //     console.log('9. Customer Name:', `${selectedCustomer.firstName} ${selectedCustomer.lastName}`);
    //     console.log('================================');
        
    //     // 🚀 Send to external verification system
    //     console.log('📡 Sending verification request to external system...');
        
    //     const response = await fetch('http://localhost:5000/api/verify-aadhaar', {
    //       method: 'POST',
    //       headers: {
    //         'Content-Type': 'application/json',
    //         'Authorization': 'Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3NTUwODkxOTcsImV4cCI6MTc1NTA5Mjc5N30.maobtctTPin5n6DJp3BhufysH2NDciGiopoCbfSCK-q_2Jc3zJlCH8dflaIa5TQDGEIhfMfXpWmtUU_P7qPUyzR1US43eJRCt4CZEvGnRA50O3reaORhlnE3mDWeWV8D9aNpEVhHpTV3wm5TDykCkWRGOQUy5aAwMRh9s_7AAr9lSNhRZKVj6WmXH7lxJfemo3G_TM2a-YRJelkjBewFqfzdi0YoZrbAu_JYM9v1Q8HVitWIfGkNnxViC0DjFaDzh18MbbwJOV1MHO6tyNDWZWGvQWSOszxFbp_3GQ30hqyUc4O6Y72lqwUYHWjYJoBfkx2pVu6Hs3JfEO-SUuomdA', // Replace with your actual API key
    //         'X-Client-ID': 'banking-system-001' // Add any required headers
    //       },
    //       body: JSON.stringify(verificationPayload)
    //     });

    //     console.log('📡 Response status:', response.status);
        
    //     if (!response.ok) {
    //       throw new Error(`HTTP error! status: ${response.status}`);
    //     }

    //     const result = await response.json();
    //     console.log('📡 Response from external system:', result);

    //     // Handle the response from external system
    //     if (result.success || result.verified) {
    //       setFormData(f => ({ ...f, aadhaarVerified: true }));
    //       setAadhaarError(null);
    //       console.log('✅ Aadhaar verification successful from external system');
          
    //       // Optional: Show success message to user
    //       alert('Aadhaar verification successful!');
    //     } else {
    //       console.log('❌ Aadhaar verification failed from external system:', result.message);
    //       setAadhaarError(result.message || 'Aadhaar verification failed');
    //     }

    //   } catch (error) {
    //     console.error('❌ External API verification error:', error);
    //     console.error('❌ Error details:', error.message);
        
    //     // Handle different types of errors
    //     if (error.name === 'TypeError' && error.message.includes('fetch')) {
    //       setAadhaarError('Network error: Unable to connect to verification service');
    //     } else if (error.message.includes('HTTP error')) {
    //       setAadhaarError('Verification service error: Please try again later');
    //     } else {
    //       setAadhaarError('Verification failed: ' + error.message);
    //     }
    //   } finally {
    //     console.log('🏁 Verification process completed');
    //     setIsVerifyingAadhaar(false);
    //   }
    // };

    const handleAadhaarChange = (raw: string) => {
      // Remove all non-digits and limit to 12 digits
      let digits = raw.replace(/\D/g, '').slice(0, 16);
      
      // Format with spaces: XXXX XXXX XXXX
      const groups = digits.match(/.{1,4}/g) || [];
      const formatted = groups.join('');
      
      setFormData(f => ({ 
        ...f, 
        aadhaarNumber: formatted,
        aadhaarVerified: false // Reset verification status when number changes
      }));
      
      // Validation
      if (digits.length === 16) {
        setAadhaarError(/^\d{16}$/.test(digits) ? null : 'Invalid Aadhaar number');
      } else if (digits.length > 0) {
        setAadhaarError('Aadhaar must be 12 digits');
      } else {
        setAadhaarError(null);
      }
    };

  const handleVerifyAadhaar = async () => {
  if (!formData.aadhaarNumber || aadhaarError) return;

  setIsVerifyingAadhaar(true);

  try {
    // Get customer data for verification
    const selectedCustomer = customers.find(c => c.id === formData.customerId);

    if (!selectedCustomer) {
      setAadhaarError('Please select a customer first');
      setIsVerifyingAadhaar(false);
      return;
    }

    // Prepare verification payload with customer data
    const verificationPayload = {
      aadhaarNumber: formData.aadhaarNumber.replace(/\s/g, ''), // Remove spaces
      customerData: {
        panNumber: selectedCustomer.panNumber,
        address: selectedCustomer.address,
        dateOfBirth: selectedCustomer.dateOfBirth,
        firstName: selectedCustomer.firstName,
        lastName: selectedCustomer.lastName
      }
    };

    // 🔍 DEBUGGING: Log all the data being sent
    console.log('=== AADHAAR VERIFICATION DEBUG ===');
    console.log('1. Selected Customer ID:', formData.customerId);
    console.log('2. Selected Customer Object:', selectedCustomer);
    console.log('3. Aadhaar Number (formatted):', formData.aadhaarNumber);
    console.log('4. Aadhaar Number (clean):', formData.aadhaarNumber.replace(/\s/g, ''));
    console.log('5. Complete Verification Payload:', JSON.stringify(verificationPayload, null, 2));
    console.log('6. Customer PAN:', selectedCustomer.panNumber);
    console.log('7. Customer Address:', selectedCustomer.address);
    console.log('8. Customer DOB:', selectedCustomer.dateOfBirth);
    console.log('9. Customer Name:', `${selectedCustomer.firstName} ${selectedCustomer.lastName}`);
    console.log('================================');

    // 🚀 Send to external verification system
    console.log('📡 Sending verification request to external system...');
    const aadhaarnum = formData.aadhaarNumber;
    console.log(aadhaarnum);
    const response = await fetch('https://j6s1rnmt-5000.inc1.devtunnels.ms/check/aadhaar/address', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uniqueID: jwtEncode(aadhaarnum, SECRET_KEY, { algorithm: 'ES256' })
      }),
    });

    const result = await response.json();
    console.log('📡 Response from external system:', result);

    // Decode dob and address from JWT tokens
    const dobDecoded = jwtDecode(result['dob']);
    const addressDecoded = jwtDecode(result['address']);

    // ✅ Format DOB to YYYY-MM-DD
    let dobFromResponse = '';
    if (typeof dobDecoded === 'string') {
  let tempDate = new Date(dobDecoded);
  tempDate.setDate(tempDate.getDate() + 1); // shift forward 1 day
  dobFromResponse = tempDate.toISOString().split('T')[0];
} else if (dobDecoded && dobDecoded.dob) {
  let tempDate = new Date(dobDecoded.dob);
  tempDate.setDate(tempDate.getDate() + 1); // shift forward 1 day
  dobFromResponse = tempDate.toISOString().split('T')[0];
}


    // ✅ Format Address into a single line
    let addressFromResponse = '';
    if (typeof addressDecoded === 'string') {
      addressFromResponse = addressDecoded;
    } else {
      addressFromResponse = [
        addressDecoded.street,
        addressDecoded.city,
        addressDecoded.state,
        addressDecoded.zip,
        addressDecoded.country
      ].filter(Boolean).join(', ');
    }

    console.log('Decoded DOB (formatted):', dobFromResponse);
    console.log('Decoded Address (formatted):', addressFromResponse);

    // Normalize strings for comparison
    const dobMatches = dobFromResponse === selectedCustomer.dateOfBirth;
    const addressMatches = addressFromResponse.trim().toLowerCase() === selectedCustomer.address.trim().toLowerCase();

    if (dobMatches && addressMatches) {
      setFormData(f => ({ ...f, aadhaarVerified: true }));
      setAadhaarError(null);
      alert('Aadhaar verification successful! DOB and Address match.');
    } else {
      let mismatchMsg = 'Verification failed due to mismatched fields: ';
      if (!dobMatches) mismatchMsg += 'Date of Birth ';
      if (!addressMatches) mismatchMsg += 'Address ';
      alert(mismatchMsg.trim());
      setFormData(f => ({ ...f, aadhaarVerified: false }));
      setAadhaarError(mismatchMsg.trim());
    }

  } catch (error) {
    console.error('❌ External API verification error:', error);
    console.error('❌ Error details:', error.message);

    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      setAadhaarError('Network error: Unable to connect to verification service');
    } else if (error.message.includes('HTTP error')) {
      setAadhaarError('Verification service error: Please try again later');
    } else {
      setAadhaarError('Verification failed: ' + error.message);
    }
  } finally {
    console.log('🏁 Verification process completed');
    setIsVerifyingAadhaar(false);
  }
};

//     const handleVerifyAadhaar = async () => {
//       if (!formData.aadhaarNumber || aadhaarError) return;
      
//       setIsVerifyingAadhaar(true);
      
//       try {
//         // Get customer data for verification
//         const selectedCustomer = customers.find(c => c.id === formData.customerId);
        
//         if (!selectedCustomer) {
//           setAadhaarError('Please select a customer first');
//           setIsVerifyingAadhaar(false);
//           return;
//         }

//         // Prepare verification payload with customer data
//         const verificationPayload = {
//           aadhaarNumber: formData.aadhaarNumber.replace(/\s/g, ''), // Remove spaces
//           customerData: {
//             panNumber: selectedCustomer.panNumber,
//             address: selectedCustomer.address,
//             dateOfBirth: selectedCustomer.dateOfBirth,
//             firstName: selectedCustomer.firstName,
//             lastName: selectedCustomer.lastName
//           }
//         };

//         // 🔍 DEBUGGING: Log all the data being sent
//         console.log('=== AADHAAR VERIFICATION DEBUG ===');
//         console.log('1. Selected Customer ID:', formData.customerId);
//         console.log('2. Selected Customer Object:', selectedCustomer);
//         console.log('3. Aadhaar Number (formatted):', formData.aadhaarNumber);
//         console.log('4. Aadhaar Number (clean):', formData.aadhaarNumber.replace(/\s/g, ''));
//         console.log('5. Complete Verification Payload:', JSON.stringify(verificationPayload, null, 2));
//         console.log('6. Customer PAN:', selectedCustomer.panNumber);
//         console.log('7. Customer Address:', selectedCustomer.address);
//         console.log('8. Customer DOB:', selectedCustomer.dateOfBirth);
//         console.log('9. Customer Name:', `${selectedCustomer.firstName} ${selectedCustomer.lastName}`);
//         console.log('================================');
        
//         // 🚀 Send to external verification system
//         console.log('📡 Sending verification request to external system...');
//         const aadhaarnum = formData.aadhaarNumber;
//         console.log(aadhaarnum);
//         const response = await fetch('https://j6s1rnmt-5000.inc1.devtunnels.ms/check/aadhaar/address', {
//         method: 'POST',
//     headers: {
//     'Content-Type': 'application/json'},

//  body: JSON.stringify({ 
//     uniqueID: jwtEncode(aadhaarnum, SECRET_KEY, { algorithm: 'ES256' })
//   }),
// });
// //         console.log('📡 Response status:', response.status);
//   console.log(response, "welcome");
        

//         const result = await response.json();
//         console.log('📡 Response from external system:', result);
//         const dob = jwtDecode(result['dob']);
//         const address = jwtDecode(result['address']);

        
//         console.log(dob);
//         console.log(address);

//         // Handle the response from external system
//         if (result.success || result.verified) {
//           setFormData(f => ({ ...f, aadhaarVerified: true }));
//           setAadhaarError(null);
//           console.log('✅ Aadhaar verification successful from external system');
          
//           // Optional: Show success message to user
//           alert('Aadhaar verification successful!');
//         } else {
//           console.log('❌ Aadhaar verification failed from external system:', result.message);
//           setAadhaarError(result.message || 'Aadhaar verification failed');
//         }

//       } catch (error) {
//         console.error('❌ External API verification error:', error);
//         console.error('❌ Error details:', error.message);
        
//         // Handle different types of errors
//         if (error.name === 'TypeError' && error.message.includes('fetch')) {
//           setAadhaarError('Network error: Unable to connect to verification service');
//         } else if (error.message.includes('HTTP error')) {
//           setAadhaarError('Verification service error: Please try again later');
//         } else {
//           setAadhaarError('Verification failed: ' + error.message);
//         }
//       } finally {
//         console.log('🏁 Verification process completed');
//         setIsVerifyingAadhaar(false);
//       }
//     };


    
  const handleDocumentNumberChange = (raw: string) => {
    const stripped = raw.replace(/\s+/g, '').toUpperCase();

    switch (formData.documentType) {
      // case 'Aadhaar': {
      //   let digits = stripped.replace(/\D/g, '').slice(0, 12);
      //   const groups = digits.match(/.{1,4}/g) || [];
      //   const formatted = groups.join(' ');
      //   setFormData(f => ({ ...f, documentNumber: formatted }));
      //   if (formatted.length === 15) {
      //     setDocNumError(/^(\d{4}\s){3}\d{4}$/.test(formatted) ? null : 'Invalid Aadhaar');
      //   } else {
      //     setDocNumError('Aadhaar must be 12 digits');
      //   }
      //   break;
      // }
      case 'PAN': {
        const pan = stripped.replace(/[^A-Z0-9]/g, '').slice(0, 10);
        setFormData(f => ({ ...f, documentNumber: pan }));
        setDocNumError(/^[A-Z]{5}\d{4}[A-Z]$/.test(pan) ? null : 'PAN = 5 letters, 4 digits, 1 letter');
        break;
      }
      case 'Passport': {
        const pass = stripped.replace(/[^A-Z0-9]/g, '').slice(0, 8);
        setFormData(f => ({ ...f, documentNumber: pass }));
        setDocNumError(/^[A-Z]\d{7}$/.test(pass) ? null : 'Passport = 1 letter + 7 digits');
        break;
      }
      case 'DriverLicense': {
        const dl = stripped.replace(/[^A-Z0-9]/g, '').slice(0, 16);
        setFormData(f => ({ ...f, documentNumber: dl }));
        setDocNumError(dl.length >= 6 ? null : 'Driver’s License ≥ 6 chars');
        break;
      }
      case 'VoterID': {
        const vid = stripped.replace(/[^A-Z0-9]/g, '').slice(0, 10);
        setFormData(f => ({ ...f, documentNumber: vid }));
        setDocNumError(/^[A-Z0-9]{10}$/.test(vid) ? null : 'Voter ID = 10 alphanumeric');
        break;
      }
      default: {
        setFormData(f => ({ ...f, documentNumber: raw }));
        setDocNumError(null);
      }
    }
  };

  const getCustomerName = (id: string) =>
    customers.find(c => c.id === id)
      ? `${customers.find(c => c.id === id)!.firstName} ${customers.find(c => c.id === id)!.lastName}`
      : 'Unknown';

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'verified': return 'bg-green-100 text-green-800';
      case 'rejected': return 'bg-red-100 text-red-800';
      default: return 'bg-yellow-100 text-yellow-800';
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">Manage KYC</h2>
        {!isFormOpen && (
          <button
            onClick={() => setIsFormOpen(true)}
            className="bg-orange-600 text-white px-4 py-2 rounded"
          >
            Add KYC 
          </button>
        )}
      </div>

      {isFormOpen && (
        <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-4 bg-gray-50 p-6 rounded mb-6">
          {/* Customer */}
          <div>
            <label className="block text-sm mb-1">Customer</label>
            <select
              required
              value={formData.customerId}
              onChange={e => handleCustomerChange(e.target.value)}
              className="w-full border px-3 py-2 rounded"
            >
              <option value="">Select a customer</option>
              {customers.map(c => (
                <option key={c.id} value={c.id}>
                  {c.firstName} {c.lastName}
                </option>
              ))}
            </select>
          </div>

          {/* PAN */}
          <div>
            <label className="block text-sm mb-1">PAN (Optional)</label>
            <input
              readOnly
              value={formData.panNumber}
              className="w-full bg-gray-100 text-gray-600 px-3 py-2 border rounded"
            />
          </div>

          {/* Doc Type */}
          <div>
            <label className="block text-sm mb-1">Document Type</label>
            <select
              required
              value={formData.documentType}
              onChange={e => {
                setFormData(f => ({ ...f, documentType: e.target.value, documentNumber: '' }));
                setDocNumError(null);
              }}
              className="w-full border px-3 py-2 rounded"
            >
              <option value="">Select type</option>
              {/* <option value="Aadhaar">Aadhaar Card</option> */}
              <option value="PAN">PAN Card</option>
              <option value="Passport">Passport</option>
              <option value="DriverLicense">Driver’s License</option>
              <option value="VoterID">Voter ID</option>
            </select>
          </div>

          {/* Doc Number */}
          <div>
            <label className="block text-sm mb-1">Document Number</label>
            <input
              required
              value={formData.documentNumber}
              onChange={e => handleDocumentNumberChange(e.target.value)}
              className={`w-full px-3 py-2 border rounded ${docNumError ? 'border-red-500' : ''}`}
            />
            {docNumError && <p className="mt-1 text-xs text-red-600">{docNumError}</p>}
          </div>

          {/* Dates & Place */}
          <div>
            <label className="block text-sm mb-1">Issued Date</label>
            <input
              type="date"
              value={formData.issuedDate}
              onChange={e => setFormData(f => ({ ...f, issuedDate: e.target.value }))}
              className="w-full px-3 py-2 border rounded"
            />
          </div>
          <div>
            <label className="block text-sm mb-1">Expiry Date</label>
            <input
              type="date"
              value={formData.expiryDate}
              onChange={e => setFormData(f => ({ ...f, expiryDate: e.target.value }))}
              className="w-full px-3 py-2 border rounded"
            />
          </div>
            <div className="col-span-2">
              <label className="block text-sm mb-1">Aadhaar Number (Optional)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="XXXX XXXX XXXX"
                  value={formData.aadhaarNumber}
                  onChange={e => handleAadhaarChange(e.target.value)}
                  className={`flex-1 px-3 py-2 border rounded ${aadhaarError ? 'border-red-500' : formData.aadhaarVerified ? 'border-green-500' : ''}`}
                />
                <button
                  type="button"
                  onClick={handleVerifyAadhaar}
                  disabled={!formData.aadhaarNumber || !!aadhaarError || isVerifyingAadhaar || formData.aadhaarVerified}
                  className={`px-4 py-2 rounded text-sm font-medium ${
                    formData.aadhaarVerified 
                      ? 'bg-green-100 text-green-800 cursor-not-allowed' 
                      : isVerifyingAadhaar
                      ? 'bg-gray-400 text-white cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {isVerifyingAadhaar ? 'Verifying...' : formData.aadhaarVerified ? 'Verified ✓' : 'Verify'}
                </button>
                {/* Debug button to show current form data */}
                <button
                  type="button"
                  onClick={() => {
                    const selectedCustomer = customers.find(c => c.id === formData.customerId);
                    console.log('🔍 CURRENT FORM STATE:', {
                      formData,
                      selectedCustomer,
                      customersArray: customers
                    });
                    alert(`Current Form Data:\nCustomer ID: ${formData.customerId}\nAadhaar: ${formData.aadhaarNumber}\nSelected Customer: ${selectedCustomer ? `${selectedCustomer.firstName} ${selectedCustomer.lastName}` : 'None'}`);
                  }}
                  className="px-2 py-2 bg-gray-500 text-white rounded text-xs"
                  title="Debug: Show current form data"
                >
                  🔍
                </button>
              </div>
              {aadhaarError && <p className="mt-1 text-xs text-red-600">{aadhaarError}</p>}
              {formData.aadhaarVerified && <p className="mt-1 text-xs text-green-600">Aadhaar verified successfully</p>}
            </div>
          <div>
            <label className="block text-sm mb-1">Place of Issue</label>
            <input
              type="text"
              value={formData.placeOfIssue}
              onChange={e => setFormData(f => ({ ...f, placeOfIssue: e.target.value }))}
              className="w-full px-3 py-2 border rounded"
            />
          </div>

         
          {/* <div className="col-span-2">
            <label className="block text-sm mb-1">Document Proof</label>
            <div className="flex items-center gap-4">
              <label htmlFor="upload" className="px-4 py-2 bg-orange-600 text-white rounded cursor-pointer">
                Choose
              </label>
              <span className="truncate w-2/3 text-sm">
                {formData.documentProof ? 'File Uploaded' : 'No file chosen'}
              </span>
            </div>
            <input
              id="upload"
              type="file"
              accept="application/pdf"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onloadend = () =>
                    setFormData(f => ({ ...f, documentProof: reader.result as string }));
                  reader.readAsDataURL(file);
                }
              }}
              className="hidden"
            />
          </div> */}

              <div className="col-span-2">
              <label className="block text-sm mb-1">Document Proof</label>
              <div className="flex items-center gap-4">
                <label htmlFor="upload" className="px-4 py-2 bg-orange-600 text-white rounded cursor-pointer">
                  Choose
                </label>

                {/* Upload Status */}
                <span className="text-green-700 font-medium">
                  {formData.documentProof ? 'Uploaded' : 'No file chosen'}
                </span>

                {/* Preview Button */}
                {formData.documentProof && (
                  <button
                    type="button"
                    onClick={() => setShowPreview(prev => !prev)}
                    className="px-3 py-1 border rounded text-sm hover:bg-gray-100"
                  >
                    {showPreview ? 'Hide Preview' : 'Preview'}
                  </button>
                )}
              </div>

              <input
                id="upload"
                type="file"
                accept="*"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      setFormData(f => ({
                        ...f,
                        documentProof: reader.result as string,
                        documentProofName: file.name,
                        documentMimeType: file.type
                      }));
                    };
                    reader.readAsDataURL(file);
                  }
                }}
                className="hidden"
              />

              {/* Conditional Preview Rendering */}
              {formData.documentProof && showPreview && (
                <div className="mt-4 border rounded overflow-hidden">
                  {formData.documentMimeType?.startsWith('image/') ? (
                    <img
                      src={formData.documentProof}
                      alt="Uploaded Preview"
                      className="max-h-64 mx-auto"
                    />
                  ) : formData.documentMimeType === 'application/pdf' ? (
                    <iframe
                      src={formData.documentProof}
                      title="PDF Preview"
                      className="w-full h-64"
                    />
                  ) : (
                    <div className="p-4 text-sm text-gray-700">
                      📄 Preview not available for this file type.
                    </div>
                  )}
                </div>
              )}
            </div>

            

          {/* Status & Banks */}
          <div>
            <label className="block text-sm mb-1">Verification Status</label>
            <select
              required
              value={formData.verificationStatus}
              onChange={e =>
                setFormData(f => ({ ...f, verificationStatus: e.target.value as any }))
              }
              className="w-full border px-3 py-2 rounded"
            >
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-sm mb-1">Linked Banks</label>
            <div className="flex flex-wrap gap-3">
              {banks.map(b => (
                <label key={b.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formData.linkedBanks.includes(b.id)}
                    onChange={e => handleBankSelection(b.id, e.target.checked)}
                  />
                  {b.name}
                </label>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="col-span-2 flex gap-4">
            <button type="submit" className="bg-orange-600 text-white px-6 py-2 rounded">
              {editingKYC ? 'Update KYC' : 'Add KYC'}
            </button>
            <button type="button" onClick={resetForm} className="bg-gray-300 px-6 py-2 rounded">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Records */}
      <div className="space-y-4">
        {kycRecords.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No KYC records yet.</p>
        ) : (
          kycRecords.map(kyc => (
            <div key={kyc.id} className="p-4 border rounded-lg bg-gray-50">
              <div className="flex justify-between">
                <div>
                  <h4 className="font-bold">{getCustomerName(kyc.customerId)}</h4>
                  <p className="text-sm">PAN: {kyc.panNumber || 'N/A'}</p>
                  <p className="text-sm">Type: {kyc.documentType}</p>
                  <p className="text-sm">Doc No: {kyc.documentNumber}</p>
                  <p className="text-sm">Issued: {kyc.issuedDate || 'N/A'}</p>
                  <p className="text-sm">Expiry: {kyc.expiryDate || 'N/A'}</p>
                  <p className="text-sm">Place: {kyc.placeOfIssue || 'N/A'}</p>
                  <span className={`text-xs px-2 py-1 rounded ${getStatusColor(kyc.verificationStatus)}`}>
                    {kyc.verificationStatus}
                  </span>
                  {/* {kyc.documentProof && (
                    <div className="mt-2 flex gap-3">
                      <a href={kyc.documentProof} target="_blank" rel="noopener noreferrer" className="underline text-blue-600 text-sm">
                        View
                      </a>
                      <a href={kyc.documentProof} download className="underline text-green-600 text-sm">
                        Download
                      </a>
                    </div>
                  )} */}
      {kyc.documentProof && (
        <div className="mt-2 flex flex-col gap-2">
          {/* View and download buttons */}
          <div className="flex gap-3">
            <button
              onClick={() =>
                setOpenPreviewId(prev => (prev === kyc.id ? null : kyc.id))
              }
              className="underline text-blue-600 text-sm"
            >
        {openPreviewId === kyc.id ? 'Hide Preview' : 'View'}
      </button>

      <a
        href={kyc.documentProof}
        download
        className="underline text-green-600 text-sm"
      >
        Download
      </a>
    </div>

      {/* Conditional Preview Rendering */}
          {openPreviewId === kyc.id && (
            <div className="mt-2">
              {kyc.documentMimeType?.startsWith('image/') ? (
                <img
                  src={kyc.documentProof}
                  alt="Preview"
                  className="max-h-64 border rounded"
                />
              ) : kyc.documentMimeType === 'application/pdf' ? (
                <iframe
                  src={kyc.documentProof}
                  title="PDF Preview"
                  className="w-full h-64 border rounded"
                />
              ) : (
                <p className="text-gray-500 text-sm">Preview not available</p>
              )}
            </div>
          )}
        </div>
      )}

              {/* Show preview if toggled */}
              {/* (The following block is redundant and causes syntax errors, so it should be removed) */}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => handleEdit(kyc)} className="text-orange-600 hover:underline text-sm">
                    Edit
                  </button>
                  <button onClick={() => onDeleteKYC(kyc.id)} className="text-red-600 hover:underline text-sm">
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

