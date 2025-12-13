import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

import { BrowserRouter } from "react-router-dom";
import { WalletBalanceProvider } from "./context/WalletBalanceContext.jsx";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <WalletBalanceProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </WalletBalanceProvider>
  </React.StrictMode>
);
