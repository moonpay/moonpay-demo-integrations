// Stand-in for your wallet's "approve this transfer" screen in the
// onInitiateDeposit flow. It sends native ETH with MetaMask.
//
// DEMO SHORTCUT: this page reads the deposit details from its URL. A real wallet
// loads them from its own backend (by deposit or transaction id), so a crafted
// link cannot make the customer send funds somewhere else.
import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Web3 from 'web3';

// Where to send the customer when they are done (the widget app).
const RETURN_URL = import.meta.env.VITE_RETURN_URL || 'http://localhost:3000';

const App = () => {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const deposit = useMemo(() => ({
    cryptoCode: searchParams.get('cryptoCode'),
    amount: searchParams.get('amount'),
    walletAddress: searchParams.get('walletAddress'),
    transactionId: searchParams.get('transactionId'),
  }), [searchParams]);

  const problem = !deposit.cryptoCode || !deposit.amount || !deposit.walletAddress
    ? 'This link is missing the deposit details.'
    : deposit.cryptoCode !== 'eth'
      ? `This demo can only send native ETH, not ${deposit.cryptoCode}.`
      : null;

  const handleSignTransaction = async () => {
    if (typeof window.ethereum === 'undefined') {
      setError('MetaMask is not installed.');
      return;
    }
    setError('');
    setSending(true);
    try {
      const web3 = new Web3(window.ethereum);
      await window.ethereum.request({ method: 'eth_requestAccounts' });
      const [fromAddress] = await web3.eth.getAccounts();

      setStatus('Waiting for MetaMask...');
      // web3 v4 resolves with the receipt, not the hash.
      const receipt = await web3.eth.sendTransaction({
        from: fromAddress,
        to: deposit.walletAddress,
        value: web3.utils.toWei(deposit.amount, 'ether'),
        gas: '21000',
      });
      const txHash = receipt.transactionHash;
      setStatus(`Deposit sent: ${txHash}`);

      // Back to the widget app.
      const back = new URL(RETURN_URL);
      back.searchParams.set('txHash', txHash);
      window.location.href = back.toString();
    } catch (e) {
      console.error('Transaction failed:', e);
      setError(`Transaction failed: ${e.message}`);
      setStatus('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Approve deposit</h1>
        {problem ? (
          <p role="alert" className="error">{problem}</p>
        ) : (
          <>
            <p><strong>Cryptocurrency:</strong> {deposit.cryptoCode.toUpperCase()}</p>
            <p><strong>Amount:</strong> {deposit.amount}</p>
            <p><strong>To (MoonPay deposit address):</strong> {deposit.walletAddress}</p>
            {deposit.transactionId && <p><strong>MoonPay transaction:</strong> {deposit.transactionId}</p>}
            <button onClick={handleSignTransaction} disabled={sending}>Send with MetaMask</button>
          </>
        )}
        {status && <p>{status}</p>}
        {error && <p role="alert" className="error">{error}</p>}
      </header>
    </div>
  );
};

export default App;
