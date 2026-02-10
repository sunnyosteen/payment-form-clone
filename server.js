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
import path from "path";
import Stripe from "stripe";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =================== MIDDLEWARE ===================
app.use(express.json());
app.use(cors());

// =================== LOGGING ===================
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

// =================== STATIC FILES ===================
// Serve built frontend from dist directory
const distPath = path.join(__dirname, "dist");
console.log(`📂 Serving static files from: ${distPath}`);

if (!fs.existsSync(distPath)) {
  console.warn('⚠️ dist directory not found! Running build...');
  // Try to build if dist doesn't exist
  const { execSync } = await import('child_process');
  try {
    execSync('npm run build', { stdio: 'inherit' });
    console.log('✅ Build completed');
  } catch (error) {
    console.error('❌ Build failed:', error.message);
  }
}

app.use(express.static(distPath));
app.use(express.static(__dirname)); // Fallback to root

// =================== API ROUTES ===================
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_default");

// API Home
app.get("/api", (req, res) => {
  res.json({
    message: "Payment API Server",
    status: "online",
    endpoints: [
      "GET /api/domain-price?domain=example.com",
      "POST /api/validate-coupon",
      "POST /api/create-payment-intent",
      "GET /api/health",
    ],
  });
});

// Domain price
app.get("/api/domain-price", (req, res) => {
  const domain = req.query.domain?.trim();
  if (!domain) return res.status(400).json({ error: "Missing domain" });

  const tld = domain.split(".").pop().toLowerCase();
  const prices = {
    com: 12.99, net: 13.99, org: 11.99, io: 38.0,
    dev: 15.0, xyz: 1.99, ng: 9.99,
  };

  res.json({
    domain,
    available: true,
    registrationPrice: prices[tld] || 20.0,
    currency: "USD",
  });
});

// Coupon validation
const COUPONS = {
  "SAVE10": { percent: 10 },
  "SAVE20": { percent: 20 },
  "WELCOME5": { amount: 5 }
};

app.post("/api/validate-coupon", (req, res) => {
  const { code, amount } = req.body;
  if (!code || !amount) return res.status(400).json({ error: "Missing parameters" });

  const coupon = COUPONS[code.toUpperCase()];
  if (!coupon) return res.json({ valid: false, finalAmount: amount });

  let finalAmount = amount;
  if (coupon.percent) {
    finalAmount = amount - (amount * coupon.percent) / 100;
  } else if (coupon.amount) {
    finalAmount = amount - coupon.amount;
  }

  if (finalAmount < 0.5) finalAmount = 0.5;

  res.json({
    valid: true,
    finalAmount: parseFloat(finalAmount.toFixed(2)),
    discountType: coupon.percent ? "percent" : "amount",
    discountValue: coupon.percent || coupon.amount,
  });
});

// Payment intent
app.post("/api/create-payment-intent", async (req, res) => {
  try {
    const { amount, currency = "usd", email } = req.body;

    if (!amount) return res.status(400).json({ error: "Missing amount" });

    // Validate amount (must be at least $0.50)
    const amountInCents = Math.round(parseFloat(amount) * 100);
    if (amountInCents < 50) {
      return res.status(400).json({ error: "Amount must be at least $0.50" });
    }

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency,
      metadata: {
        domain: req.body.domain || "unknown",
      },
      ...(email && { receipt_email: email }),
    });

    res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
    });

  } catch (error) {
    console.error("Stripe error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// =================== CATCH-ALL ROUTE ===================
// This serves the frontend for any non-API route
app.get("*", (req, res) => {
  // Don't interfere with API routes
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "API endpoint not found" });
  }

  // Serve the frontend
  res.sendFile(path.join(distPath, "index.html"));
});

// =================== ERROR HANDLING ===================
app.use((err, req, res, next) => {
  console.error("Server error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// =================== START SERVER ===================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════╗
║ 🚀 Server is running!                                    ║
║                                                          ║
║ Local:    http://localhost:${PORT}                          ║
║ Frontend: http://localhost:${PORT}                          ║
║ API:      http://localhost:${PORT}/api                     ║
║ Health:   http://localhost:${PORT}/api/health             ║
║                                                          ║
║ Environment: ${process.env.NODE_ENV || "development"}        ║
║ Node: ${process.version}                                 ║
╚══════════════════════════════════════════════════════════╝
`);
});
