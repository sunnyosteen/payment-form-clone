import { countries } from './countries.js';
const API_URL = 'http://localhost:3000/create-payment-intent';


export class PaymentForm {
  constructor (rootElement = document, options = {}) {
    this.root = rootElement;
    this.currentStep = 1;
    this.formData = {};
    this.config = {
      domain: (typeof options.domain === 'string' && options.domain.trim()) ? options.domain.trim() : undefined,
      currency: (typeof options.currency === 'string' && options.currency.trim()) ? options.currency.toUpperCase().trim() : undefined,
      basePrice: typeof options.basePrice === 'number' ? options.basePrice : 12.0,
      taxesRate: typeof options.taxesRate === 'number' ? options.taxesRate : 0.075,
      feeAmount: typeof options.feeAmount === 'number' ? options.feeAmount : 1.5,
      customer: options.customer || {},
      theme: (() => {
        const t = typeof options.theme === 'string' ? options.theme.trim().toLowerCase() : undefined;
        if (t === 'light' || t === 'dark') return t;
        return 'system';
      })(),
      domainAvailable: true // Add this field
    };

    if (!this.config.domain || !this.config.currency) {
      throw new Error('PaymentForm: domain and currency are required configuration options');
    }

    this.currencySymbol = this.getCurrencySymbol(this.config.currency);
    this.skipCustomerStep = false;

    this.initTheme();
    this.initEventListeners();
    this.populateCountries();
    this.prefillCustomerInfo();

    // Fetch domain price from backend FIRST, then compute summary
    this.fetchDomainPrice()
      .then(() => {
        this.computeAndRenderOrderSummary();
        this.setupAutoRecalculate();
        this.initStripeElements();
      })
      .catch(error => {
        console.error('Failed to fetch domain price:', error);
        // Use defaults if fetch fails
        this.computeAndRenderOrderSummary();
        this.setupAutoRecalculate();
        this.initStripeElements();
      });

    this.trackEvent && this.trackEvent('payment_form_viewed', {
      domain: this.config.domain,
      currency: this.config.currency
    });
  }

  getElement(selector) {
    return this.root?.querySelector(selector);
  }

  // initTheme() {
  //   const themeTarget = this.root?.host || document.documentElement;
  //   const systemDefault =
  //     typeof window !== 'undefined' &&
  //       window.matchMedia &&
  //       window.matchMedia('(prefers-color-scheme: dark)').matches
  //       ? 'dark'
  //       : 'light';
  //   const desired =
  //     this.config.theme === 'light' || this.config.theme === 'dark'
  //       ? this.config.theme
  //       : systemDefault;
  //   themeTarget.setAttribute('data-theme', desired);
  // }

  initTheme() {
    const themeTarget = this.root?.host || document.documentElement;
    const systemDefault =
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    const desired =
      this.config.theme === 'light' || this.config.theme === 'dark'
        ? this.config.theme
        : systemDefault;

    // Use requestAnimationFrame to ensure DOM/CSS is ready
    requestAnimationFrame(() => {
      themeTarget.setAttribute('data-theme', desired);

      // Force a reflow to ensure CSS variables update
      void themeTarget.offsetHeight;
    });
  }

  initEventListeners() {
    const next1 = this.getElement('#next-step-1');
    if (next1) next1.addEventListener('click', () => this.validateAndNextStep(1));

    const next2 = this.getElement('#next-step-2');
    if (next2) next2.addEventListener('click', () => this.validateAndNextStep(2));

    const prev1 = this.getElement('#prev-step-1');
    if (prev1) prev1.addEventListener('click', () => this.goToStep(1));

    const prev2 = this.getElement('#prev-step-2');
    if (prev2) prev2.addEventListener('click', () => this.goToStep(2));

    const formEl = this.getElement('#payment-form');
    if (formEl) formEl.addEventListener('submit', (e) => this.handleSubmit(e));

    const separateBilling = this.getElement('#separate-billing');
    if (separateBilling)
      separateBilling.addEventListener('change', (e) => {
        const billingFields = this.getElement('#billing-address-fields');
        if (e.target.checked) {
          billingFields.classList.add('show');
          this.setBillingFieldsRequired(true);
        } else {
          billingFields.classList.remove('show');
          this.setBillingFieldsRequired(false);
          this.clearBillingErrors();
        }
      });
  }


  initStripeElements() {
    // Initialize Stripe
    this.stripe = Stripe('pk_test_51Q3Jx2DZMaUVgK7sYN1vv3P01CERPFuu8wtw7pr0HeX4bRYHbZmfiPVWRHPaRetreFiCQpBjVZ9IAabo11MH4OYK00YnwL5aJN');
    const elements = this.stripe.elements();

    this.cardElement = elements.create('card', {
      hidePostalCode: true, // ✅ Hides the ZIP/postal field
      style: {
        base: {
          color: '#32325d',
          fontFamily: 'Arial, sans-serif',
          fontSize: '16px',
          '::placeholder': { color: '#aab7c4' }
        },
        invalid: { color: '#fa755a' }
      }
    });

    // ✅ Ensure container exists in Light DOM
    let lightContainer = document.getElementById('stripe-lightdom-container');
    if (!lightContainer) {
      lightContainer = document.createElement('div');
      lightContainer.id = 'stripe-lightdom-container';
      document.body.appendChild(lightContainer);
      console.warn('⚠️ Created #stripe-lightdom-container automatically in Light DOM.');
    }

    // ✅ Reset styles to ensure visibility
    Object.assign(lightContainer.style, {
      position: 'absolute',
      zIndex: '9999',
      width: '100%',
      height: '48px',
      background: 'transparent',
      display: 'block',
      border: 'none',
    });

    this.cardElement.mount(lightContainer);
    console.log('✅ Stripe Element mounted successfully in Light DOM.');

    // ✅ Find placeholder in the form (shadow DOM)
    const visualPlaceholder = this.getElement('#card-placeholder') || this.getElement('#card-element');
    if (!visualPlaceholder) {
      console.warn('⚠️ Missing #card-placeholder or #card-element in your form HTML.');
      return;
    }



    // ✅ Helper to position it correctly
    const positionStripeContainer = () => {
      const rect = visualPlaceholder.getBoundingClientRect();
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const scrollLeft = window.scrollX || document.documentElement.scrollLeft;
      Object.assign(lightContainer.style, {
        left: `${rect.left + scrollLeft}px`,
        top: `${rect.top + scrollTop}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        opacity: '1',
        pointerEvents: 'auto',
        visibility: 'visible',
      });
    };

    // Position immediately and again after a short delay (to catch render lag)
    positionStripeContainer();
    setTimeout(positionStripeContainer, 500);

    // ✅ Reposition when window resizes or scrolls
    window.addEventListener('resize', positionStripeContainer);
    window.addEventListener('scroll', positionStripeContainer);

    console.log('🎯 Stripe field visually aligned inside form.');
  }


  populateCountries() {
    const countrySelect = this.getElement('#country');
    const billingCountrySelect = this.getElement('#billing-country');
    if (!countrySelect && !billingCountrySelect) return;

    const buildOptions = () => {
      const base = [{ code: '', name: 'Select Country' }, ...countries];
      return base.map(c => `<option value="${c.code}">${c.name}</option>`).join('');
    };

    const optionsHtml = buildOptions();
    if (countrySelect && countrySelect.options.length === 0) {
      countrySelect.innerHTML = optionsHtml;
    }
    if (billingCountrySelect && billingCountrySelect.options.length === 0) {
      billingCountrySelect.innerHTML = optionsHtml;
    }
  }

  gtagAvailable() {
    return (typeof window !== 'undefined' && typeof window.gtag === 'function');
  }

  trackEvent(eventName, params = {}) {
    if (!this.gtagAvailable()) return false;
    try {
      window.gtag('event', eventName, params);
      return true;
    } catch (e) {
      return false;
    }
  }

  getCurrencySymbol(code) {
    const map = {
      USD: '$',
      EUR: '€',
      GBP: '£',
      NGN: '₦',
      GHS: '₵',
      KES: 'KSh',
      ZAR: 'R',
      INR: '₹'
    };
    return map[code] || code + ' ';
  }

  prefillCustomerInfo() {
    const { name, email, phone } = this.config.customer || {};
    const setVal = (selector, value) => {
      const el = this.getElement(selector);
      if (!el || value == null || value === '') return false;
      el.value = value;
      el.setAttribute('readonly', 'readonly');
      el.classList.add('prefilled');
      return true;
    };
    const haveName = setVal('#full-name', name);
    const haveEmail = setVal('#email', email);
    const havePhone = setVal('#phone', phone);
    this.skipCustomerStep = !!(haveName && haveEmail && havePhone);
  }


  computeAndRenderOrderSummary() {
    const subtotal = Number(this.config.basePrice);
    const tax = Math.round(subtotal * this.config.taxesRate * 100) / 100;
    const fees = Math.round(this.config.feeAmount * 100) / 100;
    const total = Math.round((subtotal + tax + fees) * 100) / 100;

    this.orderTotals = { subtotal, tax, fees, total };

    const fmt = (n) => `${this.currencySymbol}${n.toFixed(2)}`;

    const domainEl = this.getElement('#order-domain');
    const periodEl = this.getElement('#order-period');
    const totalEl = this.getElement('#order-total');

    // Add these elements to your HTML if they don't exist
    const basePriceEl = this.getElement('#order-base-price');
    const taxEl = this.getElement('#order-tax');
    const feesEl = this.getElement('#order-fees');
    const availableEl = this.getElement('#order-available');

    if (domainEl) domainEl.textContent = this.config.domain;
    if (periodEl) periodEl.textContent = '1 year';
    if (totalEl) totalEl.textContent = fmt(total);

    // Display additional details if elements exist
    if (basePriceEl) basePriceEl.textContent = fmt(subtotal);
    if (taxEl) taxEl.textContent = fmt(tax);
    if (feesEl) feesEl.textContent = fmt(fees);
    if (availableEl) {
      availableEl.textContent = this.config.domainAvailable ? '✔ Available' : '❌ Not Available';
      availableEl.style.color = this.config.domainAvailable ? 'green' : 'red';
    }
  }



  // ----------------------------------------------------------
  // Card formatting + Luhn validation
  // ----------------------------------------------------------
  setupCardFormatting() {
    const cardNumber = this.getElement('#card-number');
    const expiryDate = this.getElement('#expiry-date');
    const cvc = this.getElement('#cvc');

    if (!cardNumber || !expiryDate || !cvc) return;

    // Format card number
    cardNumber.addEventListener('input', (e) => {
      let value = e.target.value.replace(/\s/g, '').replace(/\D/g, '').substring(0, 16);
      e.target.value = value.match(/.{1,4}/g)?.join(' ') || value;

      // Run Luhn check
      const isValid = this.luhnCheck(value);
      if (!isValid) {
        cardNumber.classList.add('invalid');
      } else {
        cardNumber.classList.remove('invalid');
      }
    });

    // Format expiry (MM/YY)
    expiryDate.addEventListener('input', (e) => {
      let value = e.target.value.replace(/\D/g, '');
      if (value.length >= 2) {
        value = value.substring(0, 2) + '/' + value.substring(2, 4);
      }
      e.target.value = value;
    });

    // Format CVC
    cvc.addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/g, '').substring(0, 4);
    });
  }


  // ----------------------------------------------------------
  // Auto recalc when user changes discount, billing toggle, domain, etc.
  // ----------------------------------------------------------
  setupAutoRecalculate() {
    const fields = [
      this.getElement('#discount-code'),
      this.getElement('#separate-billing'),
      this.getElement('#country'),
      this.getElement('#billing-country'),
      this.getElement('#state'),
      this.getElement('#billing-state'),
      this.getElement('#zip'),
      this.getElement('#billing-zip')
    ];

    fields.forEach(field => {
      if (!field) return;
      field.addEventListener('input', () => this.computeAndRenderOrderSummary());
      field.addEventListener('change', () => this.computeAndRenderOrderSummary());
    });

    // Dynamic domain update typing
    if (this.config.domainInput) {
      this.config.domainInput.addEventListener('keyup', () => {
        clearTimeout(this.domainTypingTimer);
        this.domainTypingTimer = setTimeout(
          () => this.computeAndRenderOrderSummary(),
          300
        );
      });
    }
  }



  setBillingFieldsRequired(required) {
    const billingFields = [
      'billing-address-line1',
      'billing-state',
      'billing-zip',
      'billing-country'
    ];
    billingFields.forEach(fieldId => {
      const field = this.getElement(`#${fieldId}`);
      if (!field) return;
      if (required) {
        field.setAttribute('required', 'required');
      } else {
        field.removeAttribute('required');
      }
    });
  }

  clearBillingErrors() {
    const billingFields = [
      'billing-address-line1',
      'billing-state',
      'billing-zip',
      'billing-country'
    ];
    billingFields.forEach(fieldId => {
      const field = this.getElement(`#${fieldId}`);
      const errorMsg = this.getElement(`#${fieldId}-error`);
      if (field) field.classList.remove('error');
      if (errorMsg) errorMsg.classList.remove('show');
    });
  }


  validateStep(step) {

    // ----------------------------------------------------------
    // EXTRA: If custom card inputs exist (non-Stripe), validate Luhn
    // ----------------------------------------------------------
    const cardNumberInput = this.getElement('#card-number');
    if (cardNumberInput) {
      const raw = cardNumberInput.value.replace(/\s+/g, '');

      if (!this.isValidLuhn(raw)) {
        cardNumberInput.classList.add('error');

        const err = this.getElement('#card-number-error');
        if (err) err.classList.add('show');

        return false; // Stop validation if card is invalid
      }
    }

    // ----------------------------------------------------------
    // If step 3 has no field validation, skip to success
    // ----------------------------------------------------------
    if (step === 3) return true;

    // ----------------------------------------------------------
    // Normal step-based field validation
    // ----------------------------------------------------------
    let isValid = true;
    const fieldsToValidate = this.getFieldsForStep(step);

    fieldsToValidate.forEach(fieldId => {
      const field = this.getElement(`#${fieldId}`);
      const errorMsg = this.getElement(`#${fieldId}-error`);

      if (!field) return;

      // Reset
      field.classList.remove('error');
      if (errorMsg) errorMsg.classList.remove('show');

      // Required check
      if (field.hasAttribute('required') && !field.value.trim()) {
        isValid = false;
        field.classList.add('error');
        if (errorMsg) errorMsg.classList.add('show');
      }
    });

    return isValid;
  }


  getFieldsForStep(step) {
    if (step === 2) {
      return ['full-name', 'email', 'phone', 'address-line1', 'state', 'zip', 'country'];
    }
    if (step === 3) {
      const separateBilling = this.getElement('#separate-billing');
      const fields = [];
      if (separateBilling && separateBilling.checked) {
        fields.push('billing-address-line1', 'billing-state', 'billing-zip', 'billing-country');
      }
      return fields;
    }
    return [];
  }

  collectFormData() {
    const discountCode = this.getElement('#discount-code')?.value?.trim() || '';
    this.formData = {
      order: {
        domain: this.config.domain,
        currency: this.config.currency,
        discountCode,
        totals: this.orderTotals
      },
      userInfo: {
        fullName: this.getElement('#full-name')?.value?.trim() || '',
        email: this.getElement('#email')?.value?.trim() || '',
        phone: this.getElement('#phone')?.value?.trim() || '',
        address: {
          line1: this.getElement('#address-line1')?.value?.trim() || '',
          state: this.getElement('#state')?.value?.trim() || '',
          zip: this.getElement('#zip')?.value?.trim() || '',
          country: this.getElement('#country')?.value || ''
        }
      },
      paymentInfo: {
        billingAddress: {},
        separateBillingAddress: false
      }
    };
    const separateBilling = this.getElement('#separate-billing')?.checked || false;
    if (separateBilling) {
      this.formData.paymentInfo.billingAddress = {
        line1: this.getElement('#billing-address-line1')?.value?.trim() || '',
        state: this.getElement('#billing-state')?.value?.trim() || '',
        zip: this.getElement('#billing-zip')?.value?.trim() || '',
        country: this.getElement('#billing-country')?.value || ''
      };
    } else {
      this.formData.paymentInfo.billingAddress = this.formData.userInfo.address;
    }
    this.formData.paymentInfo.separateBillingAddress = separateBilling;
  }

  validateAndNextStep(currentStep) {
    if (currentStep === 1) {
      this.collectFormData();
      this.goToStep(2);
      return;
    }
    if (this.validateStep(currentStep)) {
      this.collectFormData();
      this.goToStep(currentStep + 1);
    }
  }



  goToStep(step) {
    if (step === 2 && this.skipCustomerStep) step = 3;

    this.root.querySelectorAll('.form-step').forEach(el => el.classList.remove('active'));
    this.root.querySelector(`.form-step[data-step="${step}"]`)?.classList.add('active');
    this.currentStep = step;

    // If moving to review step, render summary
    if (step === 3.5) {
      this.renderReviewStep();
    }
  }


  validateEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  }



  validatePhone(phone) {
    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length >= 10 && cleaned.length <= 15;

  }

  // ----------------------------------------------------------
  // Luhn algorithm for credit card number validation
  // ----------------------------------------------------------
  isValidLuhn(number) {
    const cleaned = number.replace(/\D/g, "");
    let sum = 0;
    let shouldDouble = false;

    for (let i = cleaned.length - 1; i >= 0; i--) {
      let digit = parseInt(cleaned[i], 10);

      if (shouldDouble) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }

      sum += digit;
      shouldDouble = !shouldDouble;
    }

    return sum % 10 === 0;
  }

  async getRecaptchaToken() {
    // Always use localhost bypass for development
    const isLocalhost = location.hostname === "localhost" ||
      location.hostname === "127.0.0.1";

    if (isLocalhost) {
      console.log("🏠 Localhost: Using reCAPTCHA bypass");
      return "local-dev-bypass"; // Your backend accepts this
    }

    // For production, get real token
    if (!window.grecaptcha) {
      console.error("reCAPTCHA not loaded");
      return null;
    }

    try {
      await window.grecaptcha.ready();
      return await window.grecaptcha.execute(
        "6LcTcfQrAAAAAPekm91Cw-1Uvyt0P9IVihHkofaN",
        { action: "payment" }
      );
    } catch (err) {
      console.error("reCAPTCHA error:", err);
      return null;
    }
  }



  async handleSubmit(e) {
    e.preventDefault();

    // ----------------------------------------------------------
    // 1️⃣ Validate the current step (Step 3 = payment/customer)
    // ----------------------------------------------------------
    if (!this.validateStep(3)) return;

    // ----------------------------------------------------------
    // 2️⃣ Collect ALL form data
    // ----------------------------------------------------------
    this.collectFormData();

    // ----------------------------------------------------------
    // EXTRA: Validate Email before going to review
    // ----------------------------------------------------------
    const emailField = this.getElement('#email');
    const emailErr = this.getElement('#email-error');
    const email = emailField?.value || '';

    // Reset previous error
    if (emailField) emailField.classList.remove('error');
    if (emailErr) emailErr.classList.remove('show');

    if (!this.validateEmail(email)) {
      if (emailField) emailField.classList.add('error');
      if (emailErr) emailErr.classList.add('show');
      return;  // stop submit
    }

    // ----------------------------------------------------------
    // 3️⃣ Go to review step (3.5)
    // ----------------------------------------------------------
    this.goToStep(3.5);
  }
  async processStripePayment() {
    if (this.isProcessingPayment) return;
    this.isProcessingPayment = true;

    this.goToStep(4);

    const setStatus = (text) => {
      const el = this.getElement("#status-text");
      if (el) el.textContent = text;
    };

    const submitBtn = document.getElementById("submit-form");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Processing...";
    }

    try {
      // ------------------------------
      // 1. Get reCAPTCHA Token
      // ------------------------------
      setStatus("Verifying you are human...");

      // Use let instead of const so we can reassign if needed
      let recaptchaToken = await this.getRecaptchaToken();
      console.log("📤 Initial reCAPTCHA token:", recaptchaToken ? "Token received" : "No token");

      // Check if we need to use bypass token
      if (!recaptchaToken) {
        const isLocalhost = location.hostname === "localhost" ||
          location.hostname === "127.0.0.1";
        if (isLocalhost) {
          console.warn("⚠️ Localhost: Using bypass token");
          recaptchaToken = "local-dev-bypass"; // ✅ This now works with 'let'
        } else {
          throw new Error("Unable to verify reCAPTCHA");
        }
      }

      // ------------------------------
      // 2. Create Payment Intent
      // ------------------------------
      setStatus("Creating payment intent...");

      const amount = Math.round(this.orderTotals.total * 100);

      console.log("📤 Sending to backend:", {
        amount,
        currency: this.config.currency.toLowerCase(),
        receipt_email: this.formData.userInfo.email,
        recaptchaToken: recaptchaToken ? `Token length: ${recaptchaToken.length}` : "None"
      });

      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount,
          currency: this.config.currency.toLowerCase(),
          receipt_email: this.formData.userInfo.email,
          recaptchaToken,
        }),
      });

      // Check for HTTP errors
      if (!res.ok) {
        const errorText = await res.text();
        console.error("❌ Server error response:", errorText);
        try {
          const errorData = JSON.parse(errorText);
          throw new Error(errorData.error || `Server error: ${res.status}`);
        } catch {
          throw new Error(`Server error ${res.status}: ${errorText}`);
        }
      }

      const data = await res.json();
      console.log("📥 Backend response:", data);

      if (data.error) throw new Error(data.error);

      if (!data.clientSecret) {
        throw new Error("No clientSecret received from server");
      }

      const { clientSecret } = data;

      // ------------------------------
      // 3. Stripe Confirmation
      // ------------------------------
      setStatus("Processing payment...");

      // Prepare billing details
      const billingDetails = {
        name: this.formData.userInfo.fullName || undefined,
        email: this.formData.userInfo.email || undefined,
        phone: this.formData.userInfo.phone || undefined,
      };

      // Only add address if we have the data
      if (this.formData.userInfo.address?.country) {
        billingDetails.address = {
          country: this.formData.userInfo.address.country,
          postal_code: this.formData.userInfo.address.zip || undefined,
        };
      }

      console.log("💳 Confirming Stripe payment with:", {
        hasCardElement: !!this.cardElement,
        billingDetails
      });

      const { error, paymentIntent } = await this.stripe.confirmCardPayment(
        clientSecret,
        {
          payment_method: {
            card: this.cardElement,
            billing_details: billingDetails,
          },
        }
      );

      if (error) {
        console.error("Stripe error:", error);
        setStatus("❌ Payment failed: " + error.message);
        return;
      }

      // ------------------------------
      // 4. Success
      // ------------------------------
      if (paymentIntent.status === "succeeded") {
        setStatus("✅ Payment succeeded!");
        await this.processPaymentFlow(paymentIntent);
      } else {
        setStatus("ℹ️ Payment status: " + paymentIntent.status);
      }
    } catch (err) {
      console.error("Payment process error:", err);
      setStatus("❌ Error: " + err.message);

      // Add retry logic or error recovery
      const isNetworkError = err.message.includes("Network") ||
        err.message.includes("fetch");
      if (isNetworkError) {
        console.log("🔄 Network error detected, you may want to retry");
      }
    } finally {
      this.isProcessingPayment = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Pay Now";
      }
    }
  }




  renderReviewStep() {
    const container = this.getElement('#review-summary');
    if (!container) return;

    const { userInfo, order, paymentInfo } = this.formData;
    const { subtotal, tax, fees, total } = this.orderTotals;

    container.innerHTML = `
    <div class="summary-item">
      <span class="summary-label">Domain:</span>
      <span class="summary-value">${order.domain}</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">Available:</span>
      <span class="summary-value" style="color: ${this.config.domainAvailable ? 'green' : 'red'}">
        ${this.config.domainAvailable ? '✔ Yes' : '❌ No'}
      </span>
    </div>
    <div class="summary-item">
      <span class="summary-label">Period:</span>
      <span class="summary-value">1 year</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">Base Price:</span>
      <span class="summary-value">${this.currencySymbol}${subtotal.toFixed(2)}</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">Tax:</span>
      <span class="summary-value">${this.currencySymbol}${tax.toFixed(2)}</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">Fees:</span>
      <span class="summary-value">${this.currencySymbol}${fees.toFixed(2)}</span>
    </div>
    <div class="summary-item total">
      <span class="summary-label">Total:</span>
      <span class="summary-value">${this.currencySymbol}${total.toFixed(2)}</span>
    </div>
    <div class="summary-item">
      <span class="summary-label">Billing Address:</span>
      <span class="summary-value">
        ${paymentInfo.separateBillingAddress ?
        `${paymentInfo.billingAddress.line1}, ${paymentInfo.billingAddress.state}, ${paymentInfo.billingAddress.zip}, ${paymentInfo.billingAddress.country}` :
        `${userInfo.address.line1}, ${userInfo.address.state}, ${userInfo.address.zip}, ${userInfo.address.country}`
      }
      </span>
    </div>
    <div class="summary-item">
      <span class="summary-label">Email:</span>
      <span class="summary-value">${userInfo.email}</span>
    </div>
  `;

    // Edit button: go back to Step 2
    this.getElement('#edit-order')?.addEventListener('click', () => this.goToStep(2));

    // Confirm & Pay: trigger Stripe
    this.getElement('#confirm-order')?.addEventListener('click', async () => {
      await this.processStripePayment();
    });
  }



  async processPaymentFlow(paymentIntent) {
    const setStatus = (text) => {
      const el = this.getElement('#status-text');
      if (el) el.textContent = text;
    };

    // Show Step 4 immediately
    this.goToStep(4);

    // 1️⃣ Simulate securing session
    setStatus('Securing session...');
    await new Promise(r => setTimeout(r, 1000));
    this.trackEvent('payment_milestone', { milestone: 'recaptcha_token_obtained' });

    // 2️⃣ Use Stripe PaymentIntent ID
    const paymentIntentId = paymentIntent?.id || 'pi_simulated_' + Math.random().toString(36).slice(2, 8);
    setStatus('Payment authorized...');
    this.trackEvent('payment_milestone', {
      milestone: 'payment_intent_created',
      payment_intent_id: paymentIntentId
    });

    // 3️⃣ Simulate charging step (already done by Stripe)
    setStatus('Charging card...');
    this.trackEvent('payment_milestone', { milestone: 'charge_attempt_started' });
    await new Promise(r => setTimeout(r, 1200));
    this.trackEvent('payment_milestone', { milestone: 'charge_succeeded' });

    // 4️⃣ Finalize domain registration (~15s)
    const steps = [
      'Verifying payment',
      'Setting up user account',
      'Acquiring domain',
      'Sending confirmation email',
      'Setting up DNS records',
      'Putting the finishing touches'
    ];
    const perStep = 15000 / steps.length;
    for (const s of steps) {
      setStatus(s + '...');
      await new Promise(r => setTimeout(r, perStep));
      this.trackEvent('payment_milestone', {
        milestone: s.toLowerCase().replace(/\s+/g, '_')
      });
    }

    // 5️⃣ Success summary
    const txnId = paymentIntentId; // use PaymentIntent ID as transaction
    const statusContainer = this.getElement('#status-content');
    if (statusContainer) {
      statusContainer.innerHTML = `
      <div class="confirmation-icon" aria-hidden="true">✓</div>
      <h2>Payment complete</h2>
      <p>Your domain purchase was successful.</p>
      <div class="summary-section">
        <div class="summary-item">
          <span class="summary-label">Domain</span>
          <span class="summary-value">${this.config.domain}</span>
        </div>
        <div class="summary-item">
          <span class="summary-label">Period</span>
          <span class="summary-value">1 year</span>
        </div>
        <div class="summary-item">
          <span class="summary-label">Amount</span>
          <span class="summary-value">${this.getCurrencySymbol(this.config.currency)}${this.orderTotals.total.toFixed(2)}</span>
        </div>
        <div class="summary-item">
          <span class="summary-label">Payment Intent</span>
          <span class="summary-value">${paymentIntentId}</span>
        </div>
        <div class="summary-item">
          <span class="summary-label">Transaction</span>
          <span class="summary-value">${txnId}</span>
        </div>
      </div>
      <p>We’ll email you next steps and credentials. You can now close this window.</p>
      <button type="button" class="btn-primary" id="close-payment-form">Close</button>
    `;
      const closeBtn = this.getElement('#close-payment-form');
      if (closeBtn) closeBtn.addEventListener('click', () => this.closeForm());
    }

    // Analytics: purchase
    const value = this.orderTotals?.total || 0;
    const coupon = this.formData?.order?.discountCode || '';
    this.trackEvent('purchase', {
      transaction_id: txnId,
      value,
      currency: this.config.currency,
      coupon: coupon || undefined,
      items: [
        {
          item_id: this.config.domain,
          item_name: 'Domain Registration',
          price: value,
          quantity: 1
        }
      ]
    });
  }


  closeForm() {
    const host = this.root.host;
    if (host && typeof host.remove === 'function') {
      this.trackEvent('payment_form_closed', {
        domain: this.config.domain,
        currency: this.config.currency
      });
      host.remove();
      return;
    }
    const container = this.getElement('.payment-form-container');
    if (container) {
      this.trackEvent('payment_form_closed', {
        domain: this.config.domain,
        currency: this.config.currency
      });
      container.style.display = 'none';
    }
  }



  async fetchDomainPrice() {
    const API_URL = 'http://localhost:3000'; // Your backend URL

    try {
      const response = await fetch(`${API_URL}/domain-price?domain=${encodeURIComponent(this.config.domain)}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch domain price: ${response.status}`);
      }

      const data = await response.json();

      // Update config with fetched data
      if (data.registrationPrice) {
        this.config.basePrice = data.registrationPrice;
      }

      if (data.available !== undefined) {
        this.config.domainAvailable = data.available;
      }

      console.log('Domain data fetched:', {
        price: this.config.basePrice,
        available: this.config.domainAvailable
      });

    } catch (error) {
      console.error('Error fetching domain price:', error);
      // Keep default values
    }
  }

}
