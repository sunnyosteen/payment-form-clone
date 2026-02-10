// import cors from "cors";
// import dotenv from "dotenv";
// import express from "express";
// import fetch from "node-fetch";
// import Stripe from "stripe";

// dotenv.config();

// const app = express();
// app.use(express.json());

// // ===================================================================
// // 1. CORS (Safe for development)
// // ===================================================================
// app.use(
//   cors({
//     origin: "*",
//     methods: ["GET", "POST", "OPTIONS"],
//     allowedHeaders: ["Content-Type", "Authorization"],
//   })
// );

// // ===================================================================
// // 2. GLOBAL LOGGER
// // ===================================================================
// app.use((req, res, next) => {
//   const start = Date.now();

//   console.log("\n==============================");
//   console.log(`➡️  ${req.method} ${req.url}`);

//   if (req.method !== "GET" && Object.keys(req.body).length > 0) {
//     console.log("📩 Body:", req.body);
//   }

//   res.on("finish", () => {
//     console.log(`⬅️  Response ${res.statusCode} (${Date.now() - start} ms)`);
//     console.log("==============================\n");
//   });

//   next();
// });



// // ===================================================================
// // 3. STRIPE INIT
// // ===================================================================
// const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// // ===================================================================
// // 4. STATIC DOMAIN PRICE LOOKUP
// // ===================================================================
// app.get("/domain-price", (req, res) => {
//   const domain = req.query.domain?.trim();

//   if (!domain) return res.status(400).json({ error: "Missing domain" });

//   const tld = domain.split(".").pop().toLowerCase();

//   const prices = {
//     com: 12.99,
//     net: 13.99,
//     org: 11.99,
//     io: 38.0,
//     dev: 15.0,
//     xyz: 1.99,
//     ng: 9.99,
//   };

//   res.json({
//     domain,
//     available: true,
//     registrationPrice: prices[tld] || 20.0,
//     currency: "USD",
//     source: "local-pricing",
//   });
// });

// // ===================================================================
// // 5. COUPON SYSTEM (NEW)
// // ===================================================================
// // Example coupons
// const COUPONS = {
//   "SAVE10": { percent: 10 },
//   "SAVE20": { percent: 20 },
//   "WELCOME5": { amount: 5 },
// };

// app.post("/validate-coupon", (req, res) => {
//   const { code, amount } = req.body;

//   if (!code) return res.status(400).json({ error: "Coupon code missing" });
//   if (!amount) return res.status(400).json({ error: "Amount missing" });

//   const coupon = COUPONS[code.toUpperCase()];

//   if (!coupon) {
//     return res.json({ valid: false, finalAmount: amount });
//   }

//   let finalAmount = amount;

//   if (coupon.percent) {
//     finalAmount = amount - (amount * coupon.percent) / 100;
//   } else if (coupon.amount) {
//     finalAmount = amount - coupon.amount;
//   }

//   if (finalAmount < 1) finalAmount = 1;

//   res.json({
//     valid: true,
//     finalAmount: Math.round(finalAmount),
//     discountType: coupon.percent ? "percent" : "amount",
//     discountValue: coupon.percent || coupon.amount,
//   });
// });

// // ===================================================================
// // 6. ROOT ENDPOINT
// // ===================================================================
// app.get("/", (req, res) => {
//   res.json({
//     message: "Payment API Server",
//     status: "online",
//     endpoints: [
//       "GET /domain-price?domain=example.com",
//       "POST /validate-coupon",
//       "POST /create-payment-intent",
//       "POST /test-recaptcha",
//       "GET /health",
//       "GET /simple-test",
//     ],
//   });
// });

// // ===================================================================
// // 7. HEALTH CHECK
// // ===================================================================
// app.get("/health", (req, res) => {
//   res.json({
//     status: "ok",
//     service: "payment-api",
//     time: new Date().toISOString(),
//   });
// });

// // ===================================================================
// // 8. SIMPLE TEST
// // ===================================================================
// app.get("/simple-test", (req, res) => {
//   res.json({
//     message: "CORS OK",
//     timestamp: new Date().toISOString(),
//   });
// });

// // ===================================================================
// // 9. PAYMENT INTENT — FIXED & CLEAN
// // ===================================================================
// app.post("/create-payment-intent", async (req, res) => {
//   try {
//     const { amount, currency = "usd", receipt_email, recaptchaToken } = req.body;

//     if (!amount) return res.status(400).json({ error: "Missing amount" });

//     // --- RECAPTCHA ---
//     if (!recaptchaToken) {
//       return res.status(400).json({ error: "Missing reCAPTCHA token" });
//     }

//     // Allow localhost bypass
//     if (recaptchaToken !== "local-dev-bypass") {
//       try {
//         const verify = await fetch(
//           "https://www.google.com/recaptcha/api/siteverify",
//           {
//             method: "POST",
//             headers: { "Content-Type": "application/x-www-form-urlencoded" },
//             body: `secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${recaptchaToken}`,
//           }
//         );

//         const verifyData = await verify.json();
//         console.log("🔐 reCAPTCHA result:", verifyData);
//       } catch (err) {
//         console.log("⚠️ reCAPTCHA verification error:", err.message);
//       }
//     }

//     // --- STRIPE PAYMENT INTENT ---
//     const intent = await stripe.paymentIntents.create({
//       amount: parseInt(amount),
//       currency,
//       receipt_email: receipt_email || undefined,
//       automatic_payment_methods: { enabled: true },
//     });

//     res.json({
//       success: true,
//       clientSecret: intent.client_secret,
//       paymentIntentId: intent.id,
//     });
//   } catch (err) {
//     console.error("❌ Stripe Error:", err);
//     res.status(500).json({ error: err.message });
//   }
// });

// // ===================================================================
// // 10. TEST RECAPTCHA
// // ===================================================================
// app.post("/test-recaptcha", async (req, res) => {
//   const { token } = req.body;

//   if (!token) return res.status(400).json({ error: "Token missing" });

//   if (token === "local-dev-bypass") {
//     return res.json({
//       success: true,
//       message: "Bypass accepted",
//       bypass: true,
//     });
//   }

//   try {
//     const verify = await fetch(
//       "https://www.google.com/recaptcha/api/siteverify",
//       {
//         method: "POST",
//         headers: { "Content-Type": "application/x-www-form-urlencoded" },
//         body: `secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${token}`,
//       }
//     );

//     const data = await verify.json();
//     res.json({ success: true, verification: data });
//   } catch (err) {
//     res.status(500).json({ error: err.message });
//   }
// });

// // ===================================================================
// // 11. START SERVER
// // ===================================================================
// const PORT = process.env.PORT || 3000;
// app.listen(PORT, () => {
//   console.log(`\n🚀 SERVER RUNNING — http://localhost:${PORT}`);
//   console.log(`🔐 ENV Loaded: Stripe + reCAPTCHA\n`);
// });

import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import fetch from "node-fetch";
import path from "path";
import Stripe from "stripe";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();

// ===================================================================
// 0. Fix __dirname for ES modules
// ===================================================================
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ===================================================================
// 1. Serve Static Files FIRST
// ===================================================================
// Try different static paths - Render might have a different structure
app.use(express.static(path.join(__dirname)));
app.use(express.static(path.join(__dirname, "dist")));
app.use(express.static(path.join(__dirname, "public"))); // Just in case

// ===================================================================
// 2. Parse JSON for API routes
// ===================================================================
app.use(express.json());

// ===================================================================
// 3. CORS
// ===================================================================
app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

// ===================================================================
// 4. GLOBAL LOGGER
// ===================================================================
app.use((req, res, next) => {
  const start = Date.now();
  console.log("\n==============================");
  console.log(`➡️  ${req.method} ${req.url}`);

  // Skip logging for static files to reduce noise
  if (!req.url.includes('.') && req.method !== 'GET') {
    if (Object.keys(req.body).length > 0) {
      console.log("📩 Body:", req.body);
    }
  }

  res.on("finish", () => {
    console.log(`⬅️  Response ${res.statusCode} (${Date.now() - start} ms)`);
    console.log("==============================\n");
  });

  next();
});

// ===================================================================
// 5. STRIPE INIT
// ===================================================================
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// ===================================================================
// 6. API ROUTES - All API routes should be under /api
// ===================================================================

// API Home
app.get("/api", (req, res) => {
  res.json({
    message: "Payment API Server",
    status: "online",
    endpoints: [
      "GET /api/domain-price?domain=example.com",
      "POST /api/validate-coupon",
      "POST /api/create-payment-intent",
      "POST /api/test-recaptcha",
      "GET /api/health",
      "GET /api/simple-test",
    ],
  });
});

// Domain Price
app.get("/api/domain-price", (req, res) => {
  const domain = req.query.domain?.trim();
  if (!domain) return res.status(400).json({ error: "Missing domain" });

  const tld = domain.split(".").pop().toLowerCase();
  const prices = {
    com: 12.99, net: 13.99, org: 11.99, io: 38.0, dev: 15.0, xyz: 1.99, ng: 9.99,
  };

  res.json({
    domain,
    available: true,
    registrationPrice: prices[tld] || 20.0,
    currency: "USD",
    source: "local-pricing",
  });
});

// Coupon Validation
const COUPONS = { "SAVE10": { percent: 10 }, "SAVE20": { percent: 20 }, "WELCOME5": { amount: 5 } };
app.post("/api/validate-coupon", (req, res) => {
  const { code, amount } = req.body;
  if (!code || !amount) return res.status(400).json({ error: "Missing parameters" });

  const coupon = COUPONS[code.toUpperCase()];
  if (!coupon) return res.json({ valid: false, finalAmount: amount });

  let finalAmount = amount;
  if (coupon.percent) finalAmount = amount - (amount * coupon.percent) / 100;
  else if (coupon.amount) finalAmount = amount - coupon.amount;
  if (finalAmount < 1) finalAmount = 1;

  res.json({
    valid: true,
    finalAmount: Math.round(finalAmount),
    discountType: coupon.percent ? "percent" : "amount",
    discountValue: coupon.percent || coupon.amount,
  });
});

// Health Check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "payment-api", time: new Date().toISOString() });
});

// Simple Test
app.get("/api/simple-test", (req, res) => {
  res.json({ message: "CORS OK", timestamp: new Date().toISOString() });
});

// Payment Intent
app.post("/api/create-payment-intent", async (req, res) => {
  try {
    const { amount, currency = "usd", receipt_email, recaptchaToken } = req.body;
    if (!amount) return res.status(400).json({ error: "Missing amount" });

    // reCAPTCHA
    if (!recaptchaToken) return res.status(400).json({ error: "Missing reCAPTCHA token" });
    if (recaptchaToken !== "local-dev-bypass") {
      try {
        const verify = await fetch("https://www.google.com/recaptcha/api/siteverify", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: `secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${recaptchaToken}`,
        });
        await verify.json();
      } catch (err) {
        console.log("⚠️ reCAPTCHA verification error:", err.message);
      }
    }

    // Stripe
    const intent = await stripe.paymentIntents.create({
      amount: parseInt(amount),
      currency,
      receipt_email: receipt_email || undefined,
      automatic_payment_methods: { enabled: true },
    });

    res.json({ success: true, clientSecret: intent.client_secret, paymentIntentId: intent.id });
  } catch (err) {
    console.error("❌ Stripe Error:", err);
    res.status(500).json({ error: err.message });
  }
});

// Test reCAPTCHA
app.post("/api/test-recaptcha", async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: "Token missing" });

  if (token === "local-dev-bypass") {
    return res.json({ success: true, message: "Bypass accepted", bypass: true });
  }

  try {
    const verify = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `secret=${process.env.RECAPTCHA_SECRET_KEY}&response=${token}`,
    });
    const data = await verify.json();
    res.json({ success: true, verification: data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ===================================================================
// 7. REMOVE THE OLD ROOT ENDPOINT - THIS IS THE PROBLEM!
// ===================================================================
// DELETE THIS ENTIRE BLOCK:
// app.get("/", (req, res) => {
//   res.json({
//     message: "Payment API Server",
//     status: "online",
//     endpoints: [...]
//   });
// });

// ===================================================================
// 8. CATCH-ALL ROUTE - SERVE FRONTEND FOR NON-API ROUTES
// ===================================================================
app.get("*", (req, res) => {
  // Don't serve index.html for API routes
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: "API endpoint not found" });
  }

  // Serve index.html for all other routes
  res.sendFile(path.join(__dirname, "index.html"));
});

// ===================================================================
// 9. START SERVER
// ===================================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════╗
║ 🚀 Server running on port ${PORT}                ║
║ 🌐 Frontend: https://domain-regristration.onrender.com ║
║ 🔗 API Base: https://domain-regristration.onrender.com/api ║
╚═══════════════════════════════════════════════╝
`);
  console.log(`📂 Serving static files from: ${__dirname}`);
  console.log(`📂 Also from: ${path.join(__dirname, "dist")}`);
});
