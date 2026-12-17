import React from 'react';
import MoonPayWidget from './MoonPayWidget';

// The hosted wallet page sends the customer back here with ?txHash= after the deposit.
const txHash = new URLSearchParams(window.location.search).get('txHash');

const App = () => {
  return (
    <div className="App">
      <header className="App-header">
        <h1>MoonPay Off-Ramp (onInitiateDeposit)</h1>
        {txHash && <p>Deposit sent: {txHash}</p>}
        <MoonPayWidget />
      </header>
    </div>
  );
};

export default App;
