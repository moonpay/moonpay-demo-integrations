import React from 'react';
import MoonPayWidget from './MoonPayWidget';

const App = () => {
  return (
    <div className="App">
      <header className="App-header">
        <h1>MoonPay On-Ramp</h1>
        <h2>Buy</h2>
        <p>The customer picks the amount in the widget.</p>
        <MoonPayWidget flow="buy" label="Buy crypto" />
        <h2>Instant buy</h2>
        <p>Amount, currency, wallet, email and order id are prefilled by the backend.</p>
        <MoonPayWidget flow="instant-buy" label="Buy now" />
      </header>
    </div>
  );
};

export default App;
