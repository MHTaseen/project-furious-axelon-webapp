import { FormEvent, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardList,
  Eye,
  EyeOff,
  FileText,
  Globe,
  LogOut,
  Moon,
  Package,
  Pencil,
  Plus,
  Settings,
  ShoppingCart,
  Sun,
  Trash2,
  Truck,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

interface AdminAccount {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: 'admin';
}

interface StaffAccount {
  id: string;
  name: string;
  phone: string;
  email: string;
  password: string;
  createdAt: string;
}

interface CustomField {
  id: string;
  name: string;
  value: string;
}

interface Product {
  id: string;
  productName: string;
  quantity: string;
  size: string;
  color: string;
  price: string;
  extraFields: CustomField[];
  dealerId?: string;
  dealerName?: string;
  createdAt: string;
}

interface Dealer {
  id: string;
  dealerName: string;
  phoneNumber: string;
  company: string;
  extraFields: CustomField[];
  createdAt: string;
}

const DEFAULT_ADMIN_ACCOUNT: AdminAccount = {
  name: 'Mahmudul Hassan Taseen',
  email: 'aajmhtaseen@gmail.com',
  phone: '',
  password: 'Abc@1234',
  role: 'admin',
};

const ACCOUNT_STORAGE_KEY = 'furious_admin_account';
const AUTH_STORAGE_KEY = 'furious_admin_session';
const STAFF_STORAGE_KEY = 'furious_staff_accounts';
const PRODUCTS_STORAGE_KEY = 'furious_products';
const DEALERS_STORAGE_KEY = 'furious_dealers';

function createEmptyField(): CustomField {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    name: '',
    value: '',
  };
}

function sanitizeNumericOrHyphen(value: string): string {
  const trimmed = value.trim();
  if (/^-+$/.test(trimmed)) return '-';
  return value.replace(/[^0-9]/g, '');
}

function isValidNumericOrHyphen(value: string): boolean {
  return value === '-' || /^[0-9]+$/.test(value);
}

function formatExcelCell(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed : '-';
}

function loadProducts(): Product[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const migrated: Product[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      if (typeof record.productName === 'string') {
        migrated.push({
          id: typeof record.id === 'string' ? record.id : String(Date.now()),
          productName: record.productName,
          quantity: typeof record.quantity === 'string' ? record.quantity : '',
          size: typeof record.size === 'string' ? record.size : '',
          color: typeof record.color === 'string' ? record.color : '',
          price: typeof record.price === 'string' ? record.price : '',
          extraFields: Array.isArray(record.extraFields)
            ? (record.extraFields as CustomField[])
            : [],
          dealerId: typeof record.dealerId === 'string' ? record.dealerId : undefined,
          dealerName: typeof record.dealerName === 'string' ? record.dealerName : undefined,
          createdAt:
            typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
        });
      } else if (Array.isArray(record.fields)) {
        const legacyFields = record.fields as CustomField[];
        const getLegacy = (key: string) =>
          legacyFields.find((f) => f.name.trim().toLowerCase() === key)?.value ?? '';
        const reserved = new Set(['name', 'product name', 'in stock', 'quantity', 'size', 'color', 'price']);
        const extras = legacyFields.filter(
          (f) => !reserved.has(f.name.trim().toLowerCase())
        );
        migrated.push({
          id: typeof record.id === 'string' ? record.id : String(Date.now()),
          productName: getLegacy('product name') || getLegacy('name'),
          quantity: sanitizeNumericOrHyphen(getLegacy('quantity') || getLegacy('in stock')),
          size: getLegacy('size'),
          color: getLegacy('color'),
          price: getLegacy('price'),
          extraFields: extras,
          createdAt:
            typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
        });
      }
    }
    return migrated;
  } catch {
    return [];
  }
}

function loadDealers(): Dealer[] {
  try {
    const raw = localStorage.getItem(DEALERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Dealer[]) : [];
  } catch {
    return [];
  }
}

function loadAdminAccount(): AdminAccount {
  try {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_ACCOUNT;
    const parsed = JSON.parse(raw) as Partial<AdminAccount>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : DEFAULT_ADMIN_ACCOUNT.name,
      email: typeof parsed.email === 'string' ? parsed.email : DEFAULT_ADMIN_ACCOUNT.email,
      phone: typeof parsed.phone === 'string' ? parsed.phone : DEFAULT_ADMIN_ACCOUNT.phone,
      password:
        typeof parsed.password === 'string' ? parsed.password : DEFAULT_ADMIN_ACCOUNT.password,
      role: 'admin',
    };
  } catch {
    return DEFAULT_ADMIN_ACCOUNT;
  }
}

function loadStaffAccounts(): StaffAccount[] {
  try {
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StaffAccount[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [language, setLanguage] = useState<'EN' | 'BN'>('EN');
  const [darkMode, setDarkMode] = useState(false);
  const [adminAccount, setAdminAccount] = useState<AdminAccount>(loadAdminAccount);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(loadStaffAccounts);
  const [products, setProducts] = useState<Product[]>(loadProducts);
  const [dealers, setDealers] = useState<Dealer[]>(loadDealers);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!saved) return false;
      const parsed = JSON.parse(saved) as { role?: string };
      return parsed.role === 'admin';
    } catch {
      return false;
    }
  });

  // Navigation state
  const [activePage, setActivePage] = useState<
    'home' | 'analytics' | 'products' | 'purchase' | 'staff' | 'settings'
  >('home');
  const [activePurchaseTab, setActivePurchaseTab] = useState<'purchase-form' | 'dealer' | null>(
    null
  );
  const [dealerAction, setDealerAction] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [dealerName, setDealerName] = useState('');
  const [dealerPhone, setDealerPhone] = useState('');
  const [dealerCompany, setDealerCompany] = useState('');
  const [dealerExtraFields, setDealerExtraFields] = useState<CustomField[]>([]);
  const [dealerError, setDealerError] = useState('');
  const [dealerMessage, setDealerMessage] = useState('');
  const [editingDealerId, setEditingDealerId] = useState<string | null>(null);
  const [editDealerName, setEditDealerName] = useState('');
  const [editDealerPhone, setEditDealerPhone] = useState('');
  const [editDealerCompany, setEditDealerCompany] = useState('');
  const [editDealerExtraFields, setEditDealerExtraFields] = useState<CustomField[]>([]);
  const [editDealerError, setEditDealerError] = useState('');

  // Purchase Form — Section 1 (Dealer) state
  const [purchaseDealerId, setPurchaseDealerId] = useState('');
  const [purchaseDealerName, setPurchaseDealerName] = useState('');
  const [purchaseDealerPhone, setPurchaseDealerPhone] = useState('');
  const [purchaseDealerCompany, setPurchaseDealerCompany] = useState('');
  const [purchaseDealerExtraFields, setPurchaseDealerExtraFields] = useState<CustomField[]>([]);
  const [purchaseDealerError, setPurchaseDealerError] = useState('');
  const [purchaseDealerMessage, setPurchaseDealerMessage] = useState('');

  // Purchase Form — Section 2 (Product) state
  const [purchaseProductId, setPurchaseProductId] = useState('');
  const [purchaseProductName, setPurchaseProductName] = useState('');
  const [purchaseProductQuantity, setPurchaseProductQuantity] = useState('');
  const [purchaseProductSize, setPurchaseProductSize] = useState('');
  const [purchaseProductColor, setPurchaseProductColor] = useState('');
  const [purchaseProductPrice, setPurchaseProductPrice] = useState('');
  const [purchaseProductExtraFields, setPurchaseProductExtraFields] = useState<CustomField[]>([]);
  const [purchaseProductError, setPurchaseProductError] = useState('');
  const [purchaseProductMessage, setPurchaseProductMessage] = useState('');
  const [purchaseFormError, setPurchaseFormError] = useState('');
  const [purchaseFormMessage, setPurchaseFormMessage] = useState('');

  // Products page state
  const [activeProductsTab, setActiveProductsTab] = useState<
    'all-products' | 'to-be-purchased' | null
  >(null);
  const [allProductsAction, setAllProductsAction] = useState<'edit' | 'delete' | null>(null);
  const [toBePurchasedAction, setToBePurchasedAction] = useState<'edit' | 'delete' | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProductName, setEditProductName] = useState('');
  const [editProductQuantity, setEditProductQuantity] = useState('');
  const [editProductSize, setEditProductSize] = useState('');
  const [editProductColor, setEditProductColor] = useState('');
  const [editProductPrice, setEditProductPrice] = useState('');
  const [editProductExtraFields, setEditProductExtraFields] = useState<CustomField[]>([]);
  const [editProductError, setEditProductError] = useState('');
  const [activeSettingsTab, setActiveSettingsTab] = useState<'my-account' | null>(null);
  const [activeStaffTab, setActiveStaffTab] = useState<'create-staff' | null>(null);

  // Sign-in & recovery form state
  const [authMode, setAuthMode] = useState<'signin' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // My Account edit form state
  const [editName, setEditName] = useState(adminAccount.name);
  const [editEmail, setEditEmail] = useState(adminAccount.email);
  const [editPhone, setEditPhone] = useState(adminAccount.phone);
  const [editPassword, setEditPassword] = useState(adminAccount.password);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  // Create Staff form state
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [staffError, setStaffError] = useState('');
  const [staffMessage, setStaffMessage] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    if (!editingDealerId && !editingProductId) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (editingDealerId) {
          setEditingDealerId(null);
          setEditDealerError('');
        }
        if (editingProductId) {
          setEditingProductId(null);
          setEditProductError('');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingDealerId, editingProductId]);

  const handleSignIn = (e: FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();

    if (
      normalizedEmail === adminAccount.email.trim().toLowerCase() &&
      password === adminAccount.password
    ) {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({
          name: adminAccount.name,
          email: adminAccount.email,
          role: adminAccount.role,
        })
      );
      setIsAuthenticated(true);
      setActivePage('home');
      setActivePurchaseTab(null);
      setDealerAction(null);
      setActiveSettingsTab(null);
      setActiveStaffTab(null);
      setError('');
      setAuthNotice('');
      setPassword('');
    } else {
      setError('Invalid email or password. Admin access only.');
      setAuthNotice('');
    }
  };

  const handleOpenForgot = () => {
    setAuthMode('forgot');
    setError('');
    setAuthNotice('');
    setRecoveryIdentifier('');
    setNewEmail('');
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
  };

  const handleResetCredentials = (e: FormEvent) => {
    e.preventDefault();
    const input = recoveryIdentifier.trim().toLowerCase();
    const matchesName = input === adminAccount.name.trim().toLowerCase();
    const matchesEmail = input === adminAccount.email.trim().toLowerCase();
    const matchesPhone =
      adminAccount.phone.trim() !== '' && input === adminAccount.phone.trim().toLowerCase();

    if (!matchesName && !matchesEmail && !matchesPhone) {
      setError('Could not verify admin identity. Enter your admin Name, Email, or Phone Number.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const updated: AdminAccount = {
      ...adminAccount,
      email: newEmail.trim() ? newEmail.trim() : adminAccount.email,
      password: newPassword,
    };

    setAdminAccount(updated);
    localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updated));
    setEmail(updated.email);
    setPassword('');
    setError('');
    setAuthMode('signin');
    setAuthNotice('Password updated. You can now sign in.');
  };

  const handleSignOut = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setIsAuthenticated(false);
    setActivePage('home');
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setAuthMode('signin');
    setEmail('');
    setPassword('');
    setError('');
    setAuthNotice('');
  };

  const handleGoHome = () => {
    setActivePage('home');
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setSaveMessage('');
    setStaffError('');
    setStaffMessage('');
  };

  const handleOpenAnalytics = () => {
    setActivePage('analytics');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenProducts = () => {
    setActivePage('products');
    setActiveProductsTab(null);
    setAllProductsAction(null);
    setToBePurchasedAction(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setEditingDealerId(null);
    setEditingProductId(null);
    setEditProductError('');
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenPurchase = () => {
    setActivePage('purchase');
    setActivePurchaseTab(null);
    setDealerAction(null);
    setDealerName('');
    setDealerPhone('');
    setDealerCompany('');
    setDealerExtraFields([]);
    setDealerError('');
    setDealerMessage('');
    setEditingDealerId(null);
    setEditDealerError('');
    setEditingProductId(null);
    setEditProductError('');
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseProductError('');
    setPurchaseProductMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    setActiveProductsTab(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenPurchaseFormTab = () => {
    setActivePurchaseTab('purchase-form');
    setDealerAction(null);
    setEditingDealerId(null);
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseProductError('');
    setPurchaseProductMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    if (purchaseDealerId) {
      const latestDealer = dealers.find((d) => d.id === purchaseDealerId);
      if (latestDealer) {
        setPurchaseDealerName(latestDealer.dealerName);
        setPurchaseDealerPhone(latestDealer.phoneNumber);
        setPurchaseDealerCompany(latestDealer.company);
        setPurchaseDealerExtraFields(latestDealer.extraFields.map((f) => ({ ...f })));
      } else {
        setPurchaseDealerId('');
      }
    }
    if (purchaseProductId) {
      const latestProduct = products.find((p) => p.id === purchaseProductId);
      if (latestProduct) {
        setPurchaseProductName(latestProduct.productName);
        setPurchaseProductQuantity(latestProduct.quantity);
        setPurchaseProductSize(latestProduct.size);
        setPurchaseProductColor(latestProduct.color);
        setPurchaseProductPrice(latestProduct.price);
        setPurchaseProductExtraFields(latestProduct.extraFields.map((f) => ({ ...f })));
      } else {
        setPurchaseProductId('');
      }
    }
  };

  const handleSelectPurchaseDealer = (selectedId: string) => {
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    if (!selectedId) {
      setPurchaseDealerId('');
      setPurchaseDealerName('');
      setPurchaseDealerPhone('');
      setPurchaseDealerCompany('');
      setPurchaseDealerExtraFields([]);
      return;
    }

    const found = dealers.find((d) => d.id === selectedId);
    if (!found) return;
    setPurchaseDealerId(found.id);
    setPurchaseDealerName(found.dealerName);
    setPurchaseDealerPhone(found.phoneNumber);
    setPurchaseDealerCompany(found.company);
    setPurchaseDealerExtraFields(found.extraFields.map((f) => ({ ...f })));
  };

  const handleAddPurchaseDealerExtraField = () => {
    setPurchaseDealerExtraFields((prev) => [...prev, createEmptyField()]);
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleRemovePurchaseDealerExtraField = (id: string) => {
    setPurchaseDealerExtraFields((prev) => prev.filter((f) => f.id !== id));
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handlePurchaseDealerExtraFieldChange = (
    id: string,
    key: 'name' | 'value',
    val: string
  ) => {
    setPurchaseDealerExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const upsertPurchaseDealer = (): { dealer: Dealer; isUpdate: boolean } | null => {
    const cleanName = purchaseDealerName.trim();
    const cleanPhone = purchaseDealerPhone.trim();
    const cleanCompany = purchaseDealerCompany.trim();

    if (!cleanName || !cleanPhone || !cleanCompany) {
      setPurchaseDealerError('Dealer Name, Phone Number, and Company Name are required.');
      setPurchaseDealerMessage('');
      return null;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setPurchaseDealerError('Phone Number must contain numbers only (or "-" if none).');
      setPurchaseDealerMessage('');
      return null;
    }

    const cleanedExtraFields = purchaseDealerExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const existing = purchaseDealerId ? dealers.find((d) => d.id === purchaseDealerId) : undefined;

    if (existing) {
      const updatedDealer: Dealer = {
        ...existing,
        dealerName: cleanName,
        phoneNumber: cleanPhone,
        company: cleanCompany,
        extraFields: cleanedExtraFields,
      };
      const next = dealers.map((d) => (d.id === existing.id ? updatedDealer : d));
      setDealers(next);
      localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
      setPurchaseDealerName(cleanName);
      setPurchaseDealerPhone(cleanPhone);
      setPurchaseDealerCompany(cleanCompany);
      setPurchaseDealerExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
      setPurchaseDealerError('');
      return { dealer: updatedDealer, isUpdate: true };
    }

    const newDealer: Dealer = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      dealerName: cleanName,
      phoneNumber: cleanPhone,
      company: cleanCompany,
      extraFields: cleanedExtraFields,
      createdAt: new Date().toISOString(),
    };
    const next = [...dealers, newDealer];
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    setPurchaseDealerId(newDealer.id);
    setPurchaseDealerName(cleanName);
    setPurchaseDealerPhone(cleanPhone);
    setPurchaseDealerCompany(cleanCompany);
    setPurchaseDealerExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
    setPurchaseDealerError('');
    return { dealer: newDealer, isUpdate: false };
  };

  const handleSavePurchaseDealer = () => {
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    const result = upsertPurchaseDealer();
    if (!result) return;
    setPurchaseDealerMessage(
      result.isUpdate
        ? 'Dealer details updated in Dealer list.'
        : 'Dealer created and saved to Dealer list.'
    );
  };

  // Purchase Form — Section 2 (Product) handlers
  const handleSelectPurchaseProduct = (selectedId: string) => {
    setPurchaseProductError('');
    setPurchaseProductMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    if (!selectedId) {
      setPurchaseProductId('');
      setPurchaseProductName('');
      setPurchaseProductQuantity('');
      setPurchaseProductSize('');
      setPurchaseProductColor('');
      setPurchaseProductPrice('');
      setPurchaseProductExtraFields([]);
      return;
    }

    const found = products.find((p) => p.id === selectedId);
    if (!found) return;
    setPurchaseProductId(found.id);
    setPurchaseProductName(found.productName);
    setPurchaseProductQuantity(found.quantity);
    setPurchaseProductSize(found.size);
    setPurchaseProductColor(found.color);
    setPurchaseProductPrice(found.price);
    setPurchaseProductExtraFields(found.extraFields.map((f) => ({ ...f })));
  };

  const handleAddPurchaseProductExtraField = () => {
    setPurchaseProductExtraFields((prev) => [...prev, createEmptyField()]);
    setPurchaseProductError('');
    setPurchaseProductMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleRemovePurchaseProductExtraField = (id: string) => {
    setPurchaseProductExtraFields((prev) => prev.filter((f) => f.id !== id));
    setPurchaseProductError('');
    setPurchaseProductMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handlePurchaseProductExtraFieldChange = (
    id: string,
    key: 'name' | 'value',
    val: string
  ) => {
    setPurchaseProductExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setPurchaseProductError('');
    setPurchaseProductMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const upsertPurchaseProduct = (linkedDealer?: {
    id: string;
    dealerName: string;
  }): { product: Product; isUpdate: boolean } | null => {
    const cleanName = purchaseProductName.trim();
    const cleanQuantity = purchaseProductQuantity.trim();
    const cleanSize = purchaseProductSize.trim();
    const cleanColor = purchaseProductColor.trim();
    const cleanPrice = purchaseProductPrice.trim();

    if (!cleanName || !cleanQuantity || !cleanSize || !cleanColor || !cleanPrice) {
      setPurchaseProductError('Product Name, Quantity, Size, Color, and Price are required.');
      setPurchaseProductMessage('');
      return null;
    }

    if (!isValidNumericOrHyphen(cleanQuantity)) {
      setPurchaseProductError('Quantity must contain numbers only (or "-" if none).');
      setPurchaseProductMessage('');
      return null;
    }

    const cleanedExtraFields = purchaseProductExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const existing = purchaseProductId
      ? products.find((p) => p.id === purchaseProductId)
      : undefined;

    if (existing) {
      const updatedProduct: Product = {
        ...existing,
        productName: cleanName,
        quantity: cleanQuantity,
        size: cleanSize,
        color: cleanColor,
        price: cleanPrice,
        extraFields: cleanedExtraFields,
        dealerId: linkedDealer ? linkedDealer.id : existing.dealerId,
        dealerName: linkedDealer ? linkedDealer.dealerName : existing.dealerName,
      };
      const next = products.map((p) => (p.id === existing.id ? updatedProduct : p));
      setProducts(next);
      localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
      setPurchaseProductName(cleanName);
      setPurchaseProductQuantity(cleanQuantity);
      setPurchaseProductSize(cleanSize);
      setPurchaseProductColor(cleanColor);
      setPurchaseProductPrice(cleanPrice);
      setPurchaseProductExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
      setPurchaseProductError('');
      return { product: updatedProduct, isUpdate: true };
    }

    const newProduct: Product = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      productName: cleanName,
      quantity: cleanQuantity,
      size: cleanSize,
      color: cleanColor,
      price: cleanPrice,
      extraFields: cleanedExtraFields,
      dealerId: linkedDealer?.id,
      dealerName: linkedDealer?.dealerName,
      createdAt: new Date().toISOString(),
    };
    const next = [...products, newProduct];
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    setPurchaseProductId(newProduct.id);
    setPurchaseProductName(cleanName);
    setPurchaseProductQuantity(cleanQuantity);
    setPurchaseProductSize(cleanSize);
    setPurchaseProductColor(cleanColor);
    setPurchaseProductPrice(cleanPrice);
    setPurchaseProductExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
    setPurchaseProductError('');
    return { product: newProduct, isUpdate: false };
  };

  const handleSavePurchaseProduct = () => {
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    const currentDealer = purchaseDealerId
      ? dealers.find((d) => d.id === purchaseDealerId)
      : undefined;
    const result = upsertPurchaseProduct(
      currentDealer ? { id: currentDealer.id, dealerName: currentDealer.dealerName } : undefined
    );
    if (!result) return;
    setPurchaseProductMessage(
      result.isUpdate
        ? 'Product details updated in All Products.'
        : 'Product saved to All Products.'
    );
  };

  const handleSubmitPurchaseForm = (e: FormEvent) => {
    e.preventDefault();
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    setPurchaseDealerMessage('');
    setPurchaseProductMessage('');

    const dealerResult = upsertPurchaseDealer();
    if (!dealerResult) {
      setPurchaseFormError('Please complete all required fields in Section 1 (Dealer Information).');
      return;
    }

    const productResult = upsertPurchaseProduct({
      id: dealerResult.dealer.id,
      dealerName: dealerResult.dealer.dealerName,
    });
    if (!productResult) {
      setPurchaseFormError('Please complete all required fields in Section 2 (Product Information).');
      return;
    }

    setPurchaseProductId('');
    setPurchaseProductName('');
    setPurchaseProductQuantity('');
    setPurchaseProductSize('');
    setPurchaseProductColor('');
    setPurchaseProductPrice('');
    setPurchaseProductExtraFields([]);
    setPurchaseFormError('');
    setPurchaseFormMessage('Purchase saved! Dealer and product details have been updated.');
  };

  const handleOpenDealerTab = () => {
    setActivePurchaseTab('dealer');
    setDealerAction(null);
    setDealerName('');
    setDealerPhone('');
    setDealerCompany('');
    setDealerExtraFields([]);
    setDealerError('');
    setDealerMessage('');
    setEditingDealerId(null);
    setEditDealerError('');
  };

  const handleAddDealerExtraField = () => {
    setDealerExtraFields((prev) => [...prev, createEmptyField()]);
    setDealerError('');
    setDealerMessage('');
  };

  const handleRemoveDealerExtraField = (id: string) => {
    setDealerExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleDealerExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setDealerExtraFields((prev) => prev.map((f) => (f.id === id ? { ...f, [key]: val } : f)));
    setDealerError('');
    setDealerMessage('');
  };

  const handleAddDealer = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = dealerName.trim();
    const cleanPhone = dealerPhone.trim();
    const cleanCompany = dealerCompany.trim();

    if (!cleanName || !cleanPhone || !cleanCompany) {
      setDealerError('Dealer Name, Phone Number, and Company Name are required.');
      setDealerMessage('');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setDealerError('Phone Number must contain numbers only (or "-" if none).');
      setDealerMessage('');
      return;
    }

    const cleanedExtraFields = dealerExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const newDealer: Dealer = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      dealerName: cleanName,
      phoneNumber: cleanPhone,
      company: cleanCompany,
      extraFields: cleanedExtraFields,
      createdAt: new Date().toISOString(),
    };

    const next = [...dealers, newDealer];
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    setDealerName('');
    setDealerPhone('');
    setDealerCompany('');
    setDealerExtraFields([]);
    setDealerError('');
    setDealerMessage('Dealer added.');
  };

  const handleStartEditDealer = (dealer: Dealer) => {
    setEditingDealerId(dealer.id);
    setEditDealerName(dealer.dealerName);
    setEditDealerPhone(dealer.phoneNumber);
    setEditDealerCompany(dealer.company);
    setEditDealerExtraFields(dealer.extraFields.map((f) => ({ ...f })));
    setEditDealerError('');
  };

  const handleCancelEditDealer = () => {
    setEditingDealerId(null);
    setEditDealerName('');
    setEditDealerPhone('');
    setEditDealerCompany('');
    setEditDealerExtraFields([]);
    setEditDealerError('');
  };

  const handleAddEditDealerExtraField = () => {
    setEditDealerExtraFields((prev) => [...prev, createEmptyField()]);
    setEditDealerError('');
  };

  const handleRemoveEditDealerExtraField = (id: string) => {
    setEditDealerExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleEditDealerExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setEditDealerExtraFields((prev) => prev.map((f) => (f.id === id ? { ...f, [key]: val } : f)));
    setEditDealerError('');
  };

  const handleSaveEditedDealer = (e: FormEvent, dealerId: string) => {
    e.preventDefault();
    const cleanName = editDealerName.trim();
    const cleanPhone = editDealerPhone.trim();
    const cleanCompany = editDealerCompany.trim();

    if (!cleanName || !cleanPhone || !cleanCompany) {
      setEditDealerError('Dealer Name, Phone Number, and Company Name are required.');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setEditDealerError('Phone Number must contain numbers only (or "-" if none).');
      return;
    }

    const cleanedExtraFields = editDealerExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const next = dealers.map((d) =>
      d.id === dealerId
        ? {
            ...d,
            dealerName: cleanName,
            phoneNumber: cleanPhone,
            company: cleanCompany,
            extraFields: cleanedExtraFields,
          }
        : d
    );
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    if (purchaseDealerId === dealerId) {
      setPurchaseDealerName(cleanName);
      setPurchaseDealerPhone(cleanPhone);
      setPurchaseDealerCompany(cleanCompany);
      setPurchaseDealerExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
    }
    handleCancelEditDealer();
  };

  const handleDeleteDealer = (dealerId: string) => {
    const next = dealers.filter((d) => d.id !== dealerId);
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    if (editingDealerId === dealerId) {
      handleCancelEditDealer();
    }
    if (purchaseDealerId === dealerId) {
      setPurchaseDealerId('');
    }
  };

  // Compute dynamic Excel-sheet columns for Dealers table
  const dealerExtraColumns: { key: string; label: string }[] = [];
  const seenDealerExtraKeys = new Set<string>();
  let hasUnnamedDealerExtra = false;

  for (const dealer of dealers) {
    for (const field of dealer.extraFields) {
      const cleanFieldName = field.name.trim();
      if (!cleanFieldName) {
        if (field.value.trim()) {
          hasUnnamedDealerExtra = true;
        }
        continue;
      }
      const lowerKey = cleanFieldName.toLowerCase();
      if (!seenDealerExtraKeys.has(lowerKey)) {
        seenDealerExtraKeys.add(lowerKey);
        dealerExtraColumns.push({ key: lowerKey, label: cleanFieldName });
      }
    }
  }

  const getDealerExtraCellValue = (dealer: Dealer, colKey: string): string => {
    const matches = dealer.extraFields
      .filter((f) => f.name.trim().toLowerCase() === colKey)
      .map((f) => f.value.trim())
      .filter(Boolean);
    return matches.join(', ');
  };

  const getDealerUnnamedExtraValue = (dealer: Dealer): string => {
    return dealer.extraFields
      .filter((f) => !f.name.trim() && f.value.trim())
      .map((f) => f.value.trim())
      .join(', ');
  };

  const activePopupDealerIndex = editingDealerId
    ? dealers.findIndex((d) => d.id === editingDealerId)
    : -1;
  const activePopupDealer = activePopupDealerIndex >= 0 ? dealers[activePopupDealerIndex] : null;

  // Products popup modal & Excel-sheet table helpers
  const handleStartEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setEditProductName(product.productName);
    setEditProductQuantity(product.quantity);
    setEditProductSize(product.size);
    setEditProductColor(product.color);
    setEditProductPrice(product.price);
    setEditProductExtraFields(product.extraFields.map((f) => ({ ...f })));
    setEditProductError('');
  };

  const handleCancelEditProduct = () => {
    setEditingProductId(null);
    setEditProductName('');
    setEditProductQuantity('');
    setEditProductSize('');
    setEditProductColor('');
    setEditProductPrice('');
    setEditProductExtraFields([]);
    setEditProductError('');
  };

  const handleAddEditProductExtraField = () => {
    setEditProductExtraFields((prev) => [...prev, createEmptyField()]);
    setEditProductError('');
  };

  const handleRemoveEditProductExtraField = (id: string) => {
    setEditProductExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleEditProductExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setEditProductExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setEditProductError('');
  };

  const handleSaveEditedProduct = (e: FormEvent, productId: string) => {
    e.preventDefault();
    const cleanName = editProductName.trim();
    const cleanQuantity = editProductQuantity.trim();
    const cleanSize = editProductSize.trim();
    const cleanColor = editProductColor.trim();
    const cleanPrice = editProductPrice.trim();

    if (!cleanName || !cleanQuantity || !cleanSize || !cleanColor || !cleanPrice) {
      setEditProductError('Product Name, Quantity, Size, Color, and Price are required.');
      return;
    }

    if (!isValidNumericOrHyphen(cleanQuantity)) {
      setEditProductError('Quantity must contain numbers only (or "-" if none).');
      return;
    }

    const cleanedExtraFields = editProductExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const next = products.map((p) =>
      p.id === productId
        ? {
            ...p,
            productName: cleanName,
            quantity: cleanQuantity,
            size: cleanSize,
            color: cleanColor,
            price: cleanPrice,
            extraFields: cleanedExtraFields,
          }
        : p
    );
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    if (purchaseProductId === productId) {
      setPurchaseProductName(cleanName);
      setPurchaseProductQuantity(cleanQuantity);
      setPurchaseProductSize(cleanSize);
      setPurchaseProductColor(cleanColor);
      setPurchaseProductPrice(cleanPrice);
      setPurchaseProductExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
    }
    handleCancelEditProduct();
  };

  const handleDeleteProduct = (productId: string) => {
    const next = products.filter((p) => p.id !== productId);
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    if (editingProductId === productId) {
      handleCancelEditProduct();
    }
    if (purchaseProductId === productId) {
      setPurchaseProductId('');
    }
  };

  const productExtraColumns: { key: string; label: string }[] = [];
  const seenProductExtraKeys = new Set<string>();
  let hasUnnamedProductExtra = false;

  for (const product of products) {
    for (const field of product.extraFields) {
      const cleanFieldName = field.name.trim();
      if (!cleanFieldName) {
        if (field.value.trim()) {
          hasUnnamedProductExtra = true;
        }
        continue;
      }
      const lowerKey = cleanFieldName.toLowerCase();
      if (!seenProductExtraKeys.has(lowerKey)) {
        seenProductExtraKeys.add(lowerKey);
        productExtraColumns.push({ key: lowerKey, label: cleanFieldName });
      }
    }
  }

  const getProductExtraCellValue = (product: Product, colKey: string): string => {
    const matches = product.extraFields
      .filter((f) => f.name.trim().toLowerCase() === colKey)
      .map((f) => f.value.trim())
      .filter(Boolean);
    return matches.join(', ');
  };

  const getProductUnnamedExtraValue = (product: Product): string => {
    return product.extraFields
      .filter((f) => !f.name.trim() && f.value.trim())
      .map((f) => f.value.trim())
      .join(', ');
  };

  const activePopupProductIndex = editingProductId
    ? products.findIndex((p) => p.id === editingProductId)
    : -1;
  const activePopupProduct = activePopupProductIndex >= 0 ? products[activePopupProductIndex] : null;

  const handleOpenStaff = () => {
    setActivePage('staff');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setStaffError('');
    setStaffMessage('');
  };

  const handleOpenCreateStaffTab = () => {
    setStaffName('');
    setStaffPhone('');
    setStaffEmail('');
    setStaffPassword('');
    setShowStaffPassword(false);
    setStaffError('');
    setStaffMessage('');
    setActiveStaffTab('create-staff');
  };

  const handleCreateStaff = (e: FormEvent) => {
    e.preventDefault();
    const normalizedEmail = staffEmail.trim().toLowerCase();

    if (normalizedEmail === adminAccount.email.trim().toLowerCase()) {
      setStaffError('This email belongs to the admin account.');
      setStaffMessage('');
      return;
    }

    const exists = staffAccounts.some(
      (staff) => staff.email.trim().toLowerCase() === normalizedEmail
    );
    if (exists) {
      setStaffError('A staff account with this email already exists.');
      setStaffMessage('');
      return;
    }

    const newStaff: StaffAccount = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: staffName.trim(),
      phone: staffPhone.trim(),
      email: staffEmail.trim(),
      password: staffPassword,
      createdAt: new Date().toISOString(),
    };

    const next = [...staffAccounts, newStaff];
    setStaffAccounts(next);
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(next));

    setStaffName('');
    setStaffPhone('');
    setStaffEmail('');
    setStaffPassword('');
    setStaffError('');
    setStaffMessage('Staff account created.');
  };

  const handleOpenSettings = () => {
    setActivePage('settings');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setSaveMessage('');
  };

  const handleOpenMyAccountTab = () => {
    setEditName(adminAccount.name);
    setEditEmail(adminAccount.email);
    setEditPhone(adminAccount.phone);
    setEditPassword(adminAccount.password);
    setShowEditPassword(false);
    setSaveMessage('');
    setActiveSettingsTab('my-account');
  };

  const handleSaveAccount = (e: FormEvent) => {
    e.preventDefault();
    const updated: AdminAccount = {
      name: editName.trim(),
      email: editEmail.trim(),
      phone: editPhone.trim(),
      password: editPassword,
      role: 'admin',
    };

    setAdminAccount(updated);
    localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updated));
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        name: updated.name,
        email: updated.email,
        role: updated.role,
      })
    );
    setSaveMessage('Account details saved.');
  };

  if (!isAuthenticated) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="brand auth-brand">
            <div className="brand-box" aria-hidden="true">
              A
            </div>
            <div className="brand-name">Axelon</div>
          </div>

          {authMode === 'signin' ? (
            <>
              <h1 className="auth-title">Admin Sign In</h1>

              <form className="auth-form" onSubmit={handleSignIn}>
                {error && <div className="auth-error">{error}</div>}
                {authNotice && <div className="save-success">{authNotice}</div>}

                <label className="auth-field">
                  <span>Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter admin email"
                    autoComplete="email"
                    required
                  />
                </label>

                <label className="auth-field">
                  <div className="field-label-row">
                    <span>Password</span>
                    <button type="button" className="auth-link" onClick={handleOpenForgot}>
                      Forgot email or password?
                    </button>
                  </div>
                  <div className="password-wrap">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </label>

                <button type="submit" className="auth-submit">
                  Sign In
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="auth-title">Reset Admin Password</h1>

              <form className="auth-form" onSubmit={handleResetCredentials}>
                {error && <div className="auth-error">{error}</div>}

                <label className="auth-field">
                  <span>Admin Name, Email, or Phone</span>
                  <input
                    type="text"
                    value={recoveryIdentifier}
                    onChange={(e) => setRecoveryIdentifier(e.target.value)}
                    placeholder="Verify with name, email, or phone"
                    required
                  />
                </label>

                <label className="auth-field">
                  <span>New Email (optional)</span>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Leave blank to keep current email"
                  />
                </label>

                <label className="auth-field">
                  <span>New Password</span>
                  <div className="password-wrap">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </label>

                <label className="auth-field">
                  <span>Confirm New Password</span>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    required
                  />
                </label>

                <button type="submit" className="auth-submit">
                  Reset Password
                </button>

                <button
                  type="button"
                  className="auth-back"
                  onClick={() => {
                    setAuthMode('signin');
                    setError('');
                  }}
                >
                  Back to Sign In
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <nav className="sidebar" aria-label="Main navigation">
        <button type="button" className="brand brand-btn" onClick={handleGoHome}>
          <div className="brand-box" aria-hidden="true">
            A
          </div>
          <div className="brand-name">Axelon</div>
        </button>

        <div className="nav-scroll">
          <button
            type="button"
            className={`nav-btn ${activePage === 'analytics' ? 'active' : ''}`}
            onClick={handleOpenAnalytics}
          >
            <BarChart3 />
            <span>Analytics</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'products' ? 'active' : ''}`}
            onClick={handleOpenProducts}
          >
            <Package />
            <span>Products</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'purchase' ? 'active' : ''}`}
            onClick={handleOpenPurchase}
          >
            <ShoppingCart />
            <span>Purchase</span>
          </button>
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`footer-btn ${activePage === 'staff' ? 'active' : ''}`}
            onClick={handleOpenStaff}
          >
            <Users />
            <span>Staff Account</span>
          </button>

          <button type="button" className="footer-btn signout-btn" onClick={handleSignOut}>
            <LogOut />
            <span>Sign Out</span>
          </button>

          <div className="toggle-row">
            <button
              type="button"
              className="toggle-btn"
              onClick={() => setLanguage((prev) => (prev === 'EN' ? 'BN' : 'EN'))}
              aria-label="Toggle language"
            >
              <Globe />
              <span>{language}</span>
            </button>

            <button
              type="button"
              className="toggle-btn"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun /> : <Moon />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          <button
            type="button"
            className={`footer-btn ${activePage === 'settings' ? 'active' : ''}`}
            onClick={handleOpenSettings}
          >
            <Settings />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      <main className="main-content">
        {activePage === 'products' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'all-products' ? 'active' : ''}`}
                onClick={() => {
                  setActiveProductsTab('all-products');
                  setAllProductsAction(null);
                  setToBePurchasedAction(null);
                  setEditingProductId(null);
                  setEditProductError('');
                }}
              >
                <Package />
                <span>All Products</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${
                  activeProductsTab === 'to-be-purchased' ? 'active' : ''
                }`}
                onClick={() => {
                  setActiveProductsTab('to-be-purchased');
                  setAllProductsAction(null);
                  setToBePurchasedAction(null);
                  setEditingProductId(null);
                  setEditProductError('');
                }}
              >
                <ClipboardList />
                <span>To be Purchased</span>
              </button>
            </div>

            {activeProductsTab === 'all-products' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${allProductsAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setAllProductsAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingProductId(null);
                      setEditProductError('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      allProductsAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setAllProductsAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingProductId(null);
                      setEditProductError('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {products.length === 0 ? (
                    <div className="search-empty">No products purchased yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint">
                        Click any product row to add, edit, or delete values.
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Product Name</th>
                              <th>Quantity</th>
                              <th>Size</th>
                              <th>Color</th>
                              <th>Price</th>
                              <th>Dealer</th>
                              {productExtraColumns.map((col) => (
                                <th key={col.key}>{col.label}</th>
                              ))}
                              {hasUnnamedProductExtra && <th>Extra</th>}
                              {(allProductsAction === 'edit' || allProductsAction === 'delete') && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {products.map((product, index) => (
                              <tr
                                key={product.id}
                                className="excel-row"
                                tabIndex={0}
                                onClick={() => handleStartEditProduct(product)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleStartEditProduct(product);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td
                                  className={
                                    formatExcelCell(product.productName) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.productName)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.quantity) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.quantity)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.size) === '-' ? 'excel-cell-empty' : ''
                                  }
                                >
                                  {formatExcelCell(product.size)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.color) === '-' ? 'excel-cell-empty' : ''
                                  }
                                >
                                  {formatExcelCell(product.color)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.price) === '-' ? 'excel-cell-empty' : ''
                                  }
                                >
                                  {formatExcelCell(product.price)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.dealerName) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.dealerName)}
                                </td>
                                {productExtraColumns.map((col) => {
                                  const displayVal = formatExcelCell(
                                    getProductExtraCellValue(product, col.key)
                                  );
                                  return (
                                    <td
                                      key={col.key}
                                      className={displayVal === '-' ? 'excel-cell-empty' : ''}
                                    >
                                      {displayVal}
                                    </td>
                                  );
                                })}
                                {hasUnnamedProductExtra && (() => {
                                  const displayVal = formatExcelCell(
                                    getProductUnnamedExtraValue(product)
                                  );
                                  return (
                                    <td className={displayVal === '-' ? 'excel-cell-empty' : ''}>
                                      {displayVal}
                                    </td>
                                  );
                                })()}
                                {allProductsAction === 'edit' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => handleStartEditProduct(product)}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                                {allProductsAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteProduct(product.id)}
                                    >
                                      <Trash2 />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeProductsTab === 'to-be-purchased' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${
                      toBePurchasedAction === 'edit' ? 'active' : ''
                    }`}
                    onClick={() =>
                      setToBePurchasedAction((prev) => (prev === 'edit' ? null : 'edit'))
                    }
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      toBePurchasedAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() =>
                      setToBePurchasedAction((prev) => (prev === 'delete' ? null : 'delete'))
                    }
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  <div className="search-empty">No items to be purchased yet.</div>
                </div>
              </div>
            )}

            {activePopupProduct && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="product-modal-title"
                onClick={handleCancelEditProduct}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div className="product-edit-header">
                      <span className="product-number">{activePopupProductIndex + 1}</span>
                      <h2 id="product-modal-title" className="modal-title">
                        Product Details
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={handleCancelEditProduct}
                      aria-label="Close popup"
                    >
                      <X />
                    </button>
                  </div>

                  <form
                    className="auth-form"
                    onSubmit={(e) => handleSaveEditedProduct(e, activePopupProduct.id)}
                  >
                    {editProductError && <div className="auth-error">{editProductError}</div>}

                    <label className="auth-field">
                      <span>Product Name *</span>
                      <input
                        type="text"
                        value={editProductName}
                        onChange={(e) => {
                          setEditProductName(e.target.value);
                          setEditProductError('');
                        }}
                        placeholder="Enter product name"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Quantity *</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editProductQuantity}
                        onChange={(e) => {
                          setEditProductQuantity(sanitizeNumericOrHyphen(e.target.value));
                          setEditProductError('');
                        }}
                        placeholder='Enter quantity (numbers only, or "-" if none)'
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Size *</span>
                      <input
                        type="text"
                        value={editProductSize}
                        onChange={(e) => {
                          setEditProductSize(e.target.value);
                          setEditProductError('');
                        }}
                        placeholder="Enter size"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Color *</span>
                      <input
                        type="text"
                        value={editProductColor}
                        onChange={(e) => {
                          setEditProductColor(e.target.value);
                          setEditProductError('');
                        }}
                        placeholder="Enter color"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Price *</span>
                      <input
                        type="text"
                        value={editProductPrice}
                        onChange={(e) => {
                          setEditProductPrice(e.target.value);
                          setEditProductError('');
                        }}
                        placeholder="Enter price"
                        required
                      />
                    </label>

                    {editProductExtraFields.length > 0 && (
                      <div className="dynamic-fields">
                        {editProductExtraFields.map((field, fieldIndex) => (
                          <div key={field.id} className="dynamic-field-row">
                            <input
                              type="text"
                              className="field-input"
                              value={field.name}
                              onChange={(e) =>
                                handleEditProductExtraFieldChange(
                                  field.id,
                                  'name',
                                  e.target.value
                                )
                              }
                              placeholder={`Extra field ${fieldIndex + 1} name`}
                              aria-label={`Extra field ${fieldIndex + 1} name`}
                            />
                            <input
                              type="text"
                              className="field-input"
                              value={field.value}
                              onChange={(e) =>
                                handleEditProductExtraFieldChange(
                                  field.id,
                                  'value',
                                  e.target.value
                                )
                              }
                              placeholder="Value"
                              aria-label={`Extra field ${fieldIndex + 1} value`}
                            />
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleRemoveEditProductExtraField(field.id)}
                              aria-label="Delete field"
                            >
                              <Trash2 />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="add-field-btn"
                      onClick={handleAddEditProductExtraField}
                    >
                      <Plus />
                      <span>Add Field</span>
                    </button>

                    <div className="modal-footer">
                      <div className="product-edit-actions">
                        <button type="submit" className="product-save-btn">
                          Save Changes
                        </button>
                        <button
                          type="button"
                          className="product-cancel-btn"
                          onClick={handleCancelEditProduct}
                        >
                          Cancel
                        </button>
                      </div>

                      <button
                        type="button"
                        className="product-action-btn product-delete-btn"
                        onClick={() => handleDeleteProduct(activePopupProduct.id)}
                      >
                        <Trash2 />
                        <span>Delete Product</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activePage === 'purchase' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activePurchaseTab === 'purchase-form' ? 'active' : ''}`}
                onClick={handleOpenPurchaseFormTab}
              >
                <FileText />
                <span>Purchase Form</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activePurchaseTab === 'dealer' ? 'active' : ''}`}
                onClick={handleOpenDealerTab}
              >
                <Truck />
                <span>Dealer</span>
              </button>
            </div>

            {activePurchaseTab === 'purchase-form' && (
              <section className="account-card product-form-card">
                <h2 className="account-title">Purchase Form</h2>

                <form className="auth-form" onSubmit={handleSubmitPurchaseForm}>
                  {purchaseFormError && <div className="auth-error">{purchaseFormError}</div>}
                  {purchaseFormMessage && <div className="save-success">{purchaseFormMessage}</div>}

                  <div className="purchase-subsection-header">
                    <h3 className="purchase-subsection-title">Dealer Information</h3>
                    <div className="purchase-subsection-actions">
                      <button
                        type="button"
                        className="product-action-btn"
                        onClick={handleSavePurchaseDealer}
                      >
                        <span>{purchaseDealerId ? 'Update Dealer' : 'Save Dealer'}</span>
                      </button>
                      {purchaseDealerId && (
                        <button
                          type="button"
                          className="product-action-btn"
                          onClick={() => handleSelectPurchaseDealer('')}
                        >
                          <Plus />
                          <span>New</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {purchaseDealerError && <div className="auth-error">{purchaseDealerError}</div>}
                  {purchaseDealerMessage && (
                    <div className="save-success">{purchaseDealerMessage}</div>
                  )}

                  <label className="auth-field">
                    <span>Select Existing Dealer (optional)</span>
                    <select
                      className="auth-select"
                      value={purchaseDealerId}
                      onChange={(e) => handleSelectPurchaseDealer(e.target.value)}
                    >
                      <option value="">
                        {dealers.length > 0
                          ? 'Create a new dealer (or select saved dealer)'
                          : 'No saved dealers yet — enter details below'}
                      </option>
                      {dealers.map((dealer) => (
                        <option key={dealer.id} value={dealer.id}>
                          {dealer.dealerName} — {dealer.company}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="auth-field">
                    <span>Dealer Name *</span>
                    <input
                      type="text"
                      value={purchaseDealerName}
                      onChange={(e) => {
                        setPurchaseDealerName(e.target.value);
                        setPurchaseDealerError('');
                        setPurchaseDealerMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter dealer name"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Phone Number *</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={purchaseDealerPhone}
                      onChange={(e) => {
                        setPurchaseDealerPhone(sanitizeNumericOrHyphen(e.target.value));
                        setPurchaseDealerError('');
                        setPurchaseDealerMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder='Enter phone number (numbers only, or "-" if none)'
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Company Name *</span>
                    <input
                      type="text"
                      value={purchaseDealerCompany}
                      onChange={(e) => {
                        setPurchaseDealerCompany(e.target.value);
                        setPurchaseDealerError('');
                        setPurchaseDealerMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter company name"
                      required
                    />
                  </label>

                  {purchaseDealerExtraFields.length > 0 && (
                    <div className="dynamic-fields">
                      {purchaseDealerExtraFields.map((field, index) => (
                        <div key={field.id} className="dynamic-field-row">
                          <input
                            type="text"
                            className="field-input"
                            value={field.name}
                            onChange={(e) =>
                              handlePurchaseDealerExtraFieldChange(
                                field.id,
                                'name',
                                e.target.value
                              )
                            }
                            placeholder={`Extra field ${index + 1} name`}
                            aria-label={`Extra field ${index + 1} name`}
                          />
                          <input
                            type="text"
                            className="field-input"
                            value={field.value}
                            onChange={(e) =>
                              handlePurchaseDealerExtraFieldChange(
                                field.id,
                                'value',
                                e.target.value
                              )
                            }
                            placeholder="Value"
                            aria-label={`Extra field ${index + 1} value`}
                          />
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() => handleRemovePurchaseDealerExtraField(field.id)}
                            aria-label="Remove field"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="add-field-btn"
                    onClick={handleAddPurchaseDealerExtraField}
                  >
                    <Plus />
                    <span>Add Field</span>
                  </button>

                  <hr className="purchase-section-divider" />

                  <div className="purchase-subsection-header">
                    <h3 className="purchase-subsection-title">Product Information</h3>
                    <div className="purchase-subsection-actions">
                      <button
                        type="button"
                        className="product-action-btn"
                        onClick={handleSavePurchaseProduct}
                      >
                        <span>{purchaseProductId ? 'Update Product' : 'Save Product'}</span>
                      </button>
                      {purchaseProductId && (
                        <button
                          type="button"
                          className="product-action-btn"
                          onClick={() => handleSelectPurchaseProduct('')}
                        >
                          <Plus />
                          <span>New</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {purchaseProductError && <div className="auth-error">{purchaseProductError}</div>}
                  {purchaseProductMessage && (
                    <div className="save-success">{purchaseProductMessage}</div>
                  )}

                  <label className="auth-field">
                    <span>Select Existing Product (optional)</span>
                    <select
                      className="auth-select"
                      value={purchaseProductId}
                      onChange={(e) => handleSelectPurchaseProduct(e.target.value)}
                    >
                      <option value="">
                        {products.length > 0
                          ? 'Enter a new product (or select saved product)'
                          : 'No saved products yet — enter details below'}
                      </option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.productName}
                          {product.size || product.color
                            ? ` — ${[product.size, product.color].filter(Boolean).join(' / ')}`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="auth-field">
                    <span>Product Name *</span>
                    <input
                      type="text"
                      value={purchaseProductName}
                      onChange={(e) => {
                        setPurchaseProductName(e.target.value);
                        setPurchaseProductError('');
                        setPurchaseProductMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter product name"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Quantity *</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={purchaseProductQuantity}
                      onChange={(e) => {
                        setPurchaseProductQuantity(sanitizeNumericOrHyphen(e.target.value));
                        setPurchaseProductError('');
                        setPurchaseProductMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder='Enter quantity (numbers only, or "-" if none)'
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Size *</span>
                    <input
                      type="text"
                      value={purchaseProductSize}
                      onChange={(e) => {
                        setPurchaseProductSize(e.target.value);
                        setPurchaseProductError('');
                        setPurchaseProductMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter size"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Color *</span>
                    <input
                      type="text"
                      value={purchaseProductColor}
                      onChange={(e) => {
                        setPurchaseProductColor(e.target.value);
                        setPurchaseProductError('');
                        setPurchaseProductMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter color"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Price *</span>
                    <input
                      type="text"
                      value={purchaseProductPrice}
                      onChange={(e) => {
                        setPurchaseProductPrice(e.target.value);
                        setPurchaseProductError('');
                        setPurchaseProductMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter price"
                      required
                    />
                  </label>

                  {purchaseProductExtraFields.length > 0 && (
                    <div className="dynamic-fields">
                      {purchaseProductExtraFields.map((field, index) => (
                        <div key={field.id} className="dynamic-field-row">
                          <input
                            type="text"
                            className="field-input"
                            value={field.name}
                            onChange={(e) =>
                              handlePurchaseProductExtraFieldChange(
                                field.id,
                                'name',
                                e.target.value
                              )
                            }
                            placeholder={`Extra field ${index + 1} name`}
                            aria-label={`Extra field ${index + 1} name`}
                          />
                          <input
                            type="text"
                            className="field-input"
                            value={field.value}
                            onChange={(e) =>
                              handlePurchaseProductExtraFieldChange(
                                field.id,
                                'value',
                                e.target.value
                              )
                            }
                            placeholder="Value"
                            aria-label={`Extra field ${index + 1} value`}
                          />
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() => handleRemovePurchaseProductExtraField(field.id)}
                            aria-label="Remove field"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="add-field-btn"
                    onClick={handleAddPurchaseProductExtraField}
                  >
                    <Plus />
                    <span>Add Field</span>
                  </button>

                  <button type="submit" className="auth-submit">
                    Save Purchase
                  </button>
                </form>
              </section>
            )}

            {activePurchaseTab === 'dealer' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${dealerAction === 'add' ? 'active' : ''}`}
                    onClick={() => {
                      setDealerAction('add');
                      setEditingDealerId(null);
                      setDealerError('');
                      setDealerMessage('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${dealerAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setDealerAction('edit');
                      setEditingDealerId(null);
                      setDealerError('');
                      setDealerMessage('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      dealerAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setDealerAction('delete');
                      setEditingDealerId(null);
                      setDealerError('');
                      setDealerMessage('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {dealerAction === 'add' && (
                    <section className="account-card product-form-card">
                      <h2 className="account-title">Add Dealer</h2>

                      <form className="auth-form" onSubmit={handleAddDealer}>
                        {dealerError && <div className="auth-error">{dealerError}</div>}
                        {dealerMessage && <div className="save-success">{dealerMessage}</div>}

                        <label className="auth-field">
                          <span>Dealer Name *</span>
                          <input
                            type="text"
                            value={dealerName}
                            onChange={(e) => {
                              setDealerName(e.target.value);
                              setDealerError('');
                              setDealerMessage('');
                            }}
                            placeholder="Enter dealer name"
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Phone Number *</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={dealerPhone}
                            onChange={(e) => {
                              setDealerPhone(sanitizeNumericOrHyphen(e.target.value));
                              setDealerError('');
                              setDealerMessage('');
                            }}
                            placeholder='Enter phone number (numbers only, or "-" if none)'
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Company Name *</span>
                          <input
                            type="text"
                            value={dealerCompany}
                            onChange={(e) => {
                              setDealerCompany(e.target.value);
                              setDealerError('');
                              setDealerMessage('');
                            }}
                            placeholder="Enter company name"
                            required
                          />
                        </label>

                        {dealerExtraFields.length > 0 && (
                          <div className="dynamic-fields">
                            {dealerExtraFields.map((field, index) => (
                              <div key={field.id} className="dynamic-field-row">
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.name}
                                  onChange={(e) =>
                                    handleDealerExtraFieldChange(field.id, 'name', e.target.value)
                                  }
                                  placeholder={`Extra field ${index + 1} name`}
                                  aria-label={`Extra field ${index + 1} name`}
                                />
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.value}
                                  onChange={(e) =>
                                    handleDealerExtraFieldChange(field.id, 'value', e.target.value)
                                  }
                                  placeholder="Value"
                                  aria-label={`Extra field ${index + 1} value`}
                                />
                                <button
                                  type="button"
                                  className="remove-field-btn"
                                  onClick={() => handleRemoveDealerExtraField(field.id)}
                                  aria-label="Remove field"
                                >
                                  <Trash2 />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          className="add-field-btn"
                          onClick={handleAddDealerExtraField}
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>

                        <button type="submit" className="auth-submit">
                          Add Dealer
                        </button>
                      </form>
                    </section>
                  )}

                  {dealers.length === 0 ? (
                    <div className="search-empty">No dealers added yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint">
                        Click any dealer row to add, edit, or delete values.
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Dealer Name</th>
                              <th>Phone Number</th>
                              <th>Company Name</th>
                              {dealerExtraColumns.map((col) => (
                                <th key={col.key}>{col.label}</th>
                              ))}
                              {hasUnnamedDealerExtra && <th>Extra</th>}
                              {(dealerAction === 'edit' || dealerAction === 'delete') && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {dealers.map((dealer, index) => (
                              <tr
                                key={dealer.id}
                                className="excel-row"
                                tabIndex={0}
                                onClick={() => handleStartEditDealer(dealer)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleStartEditDealer(dealer);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td
                                  className={
                                    formatExcelCell(dealer.dealerName) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(dealer.dealerName)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(dealer.phoneNumber) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(dealer.phoneNumber)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(dealer.company) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(dealer.company)}
                                </td>
                                {dealerExtraColumns.map((col) => {
                                  const displayVal = formatExcelCell(
                                    getDealerExtraCellValue(dealer, col.key)
                                  );
                                  return (
                                    <td
                                      key={col.key}
                                      className={displayVal === '-' ? 'excel-cell-empty' : ''}
                                    >
                                      {displayVal}
                                    </td>
                                  );
                                })}
                                {hasUnnamedDealerExtra && (() => {
                                  const displayVal = formatExcelCell(
                                    getDealerUnnamedExtraValue(dealer)
                                  );
                                  return (
                                    <td className={displayVal === '-' ? 'excel-cell-empty' : ''}>
                                      {displayVal}
                                    </td>
                                  );
                                })()}
                                {dealerAction === 'edit' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => handleStartEditDealer(dealer)}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                                {dealerAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteDealer(dealer.id)}
                                    >
                                      <Trash2 />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activePopupDealer && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="dealer-modal-title"
                onClick={handleCancelEditDealer}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div className="product-edit-header">
                      <span className="product-number">{activePopupDealerIndex + 1}</span>
                      <h2 id="dealer-modal-title" className="modal-title">
                        Dealer Details
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={handleCancelEditDealer}
                      aria-label="Close popup"
                    >
                      <X />
                    </button>
                  </div>

                  <form
                    className="auth-form"
                    onSubmit={(e) => handleSaveEditedDealer(e, activePopupDealer.id)}
                  >
                    {editDealerError && <div className="auth-error">{editDealerError}</div>}

                    <label className="auth-field">
                      <span>Dealer Name *</span>
                      <input
                        type="text"
                        value={editDealerName}
                        onChange={(e) => {
                          setEditDealerName(e.target.value);
                          setEditDealerError('');
                        }}
                        placeholder="Enter dealer name"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Phone Number *</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editDealerPhone}
                        onChange={(e) => {
                          setEditDealerPhone(sanitizeNumericOrHyphen(e.target.value));
                          setEditDealerError('');
                        }}
                        placeholder='Enter phone number (numbers only, or "-" if none)'
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Company Name *</span>
                      <input
                        type="text"
                        value={editDealerCompany}
                        onChange={(e) => {
                          setEditDealerCompany(e.target.value);
                          setEditDealerError('');
                        }}
                        placeholder="Enter company name"
                        required
                      />
                    </label>

                    {editDealerExtraFields.length > 0 && (
                      <div className="dynamic-fields">
                        {editDealerExtraFields.map((field, fieldIndex) => (
                          <div key={field.id} className="dynamic-field-row">
                            <input
                              type="text"
                              className="field-input"
                              value={field.name}
                              onChange={(e) =>
                                handleEditDealerExtraFieldChange(field.id, 'name', e.target.value)
                              }
                              placeholder={`Extra field ${fieldIndex + 1} name`}
                              aria-label={`Extra field ${fieldIndex + 1} name`}
                            />
                            <input
                              type="text"
                              className="field-input"
                              value={field.value}
                              onChange={(e) =>
                                handleEditDealerExtraFieldChange(field.id, 'value', e.target.value)
                              }
                              placeholder="Value"
                              aria-label={`Extra field ${fieldIndex + 1} value`}
                            />
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleRemoveEditDealerExtraField(field.id)}
                              aria-label="Delete field"
                            >
                              <Trash2 />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="add-field-btn"
                      onClick={handleAddEditDealerExtraField}
                    >
                      <Plus />
                      <span>Add Field</span>
                    </button>

                    <div className="modal-footer">
                      <div className="product-edit-actions">
                        <button type="submit" className="product-save-btn">
                          Save Changes
                        </button>
                        <button
                          type="button"
                          className="product-cancel-btn"
                          onClick={handleCancelEditDealer}
                        >
                          Cancel
                        </button>
                      </div>

                      <button
                        type="button"
                        className="product-action-btn product-delete-btn"
                        onClick={() => handleDeleteDealer(activePopupDealer.id)}
                      >
                        <Trash2 />
                        <span>Delete Dealer</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activePage === 'staff' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activeStaffTab === 'create-staff' ? 'active' : ''}`}
                onClick={handleOpenCreateStaffTab}
              >
                <UserPlus />
                <span>Create Staff</span>
              </button>
            </div>

            {activeStaffTab === 'create-staff' && (
              <section className="account-card">
                <h2 className="account-title">Create Staff</h2>

                <form className="auth-form" onSubmit={handleCreateStaff}>
                  {staffError && <div className="auth-error">{staffError}</div>}
                  {staffMessage && <div className="save-success">{staffMessage}</div>}

                  <label className="auth-field">
                    <span>Name</span>
                    <input
                      type="text"
                      value={staffName}
                      onChange={(e) => {
                        setStaffName(e.target.value);
                        setStaffError('');
                        setStaffMessage('');
                      }}
                      placeholder="Enter staff name"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Phone Number</span>
                    <input
                      type="tel"
                      value={staffPhone}
                      onChange={(e) => {
                        setStaffPhone(e.target.value);
                        setStaffError('');
                        setStaffMessage('');
                      }}
                      placeholder="Enter phone number"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Email</span>
                    <input
                      type="email"
                      value={staffEmail}
                      onChange={(e) => {
                        setStaffEmail(e.target.value);
                        setStaffError('');
                        setStaffMessage('');
                      }}
                      placeholder="Enter staff email"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Password</span>
                    <div className="password-wrap">
                      <input
                        type={showStaffPassword ? 'text' : 'password'}
                        value={staffPassword}
                        onChange={(e) => {
                          setStaffPassword(e.target.value);
                          setStaffError('');
                          setStaffMessage('');
                        }}
                        placeholder="Enter password"
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowStaffPassword((prev) => !prev)}
                        aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
                      >
                        {showStaffPassword ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Create Staff
                  </button>
                </form>
              </section>
            )}
          </div>
        )}

        {activePage === 'settings' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activeSettingsTab === 'my-account' ? 'active' : ''}`}
                onClick={handleOpenMyAccountTab}
              >
                <User />
                <span>My Account</span>
              </button>
            </div>

            {activeSettingsTab === 'my-account' && (
              <section className="account-card">
                <h2 className="account-title">My Account</h2>

                <form className="auth-form" onSubmit={handleSaveAccount}>
                  {saveMessage && <div className="save-success">{saveMessage}</div>}

                  <label className="auth-field">
                    <span>Name</span>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => {
                        setEditName(e.target.value);
                        setSaveMessage('');
                      }}
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Email</span>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => {
                        setEditEmail(e.target.value);
                        setSaveMessage('');
                      }}
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Phone Number</span>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => {
                        setEditPhone(e.target.value);
                        setSaveMessage('');
                      }}
                      placeholder="Enter phone number"
                    />
                  </label>

                  <label className="auth-field">
                    <span>Password</span>
                    <div className="password-wrap">
                      <input
                        type={showEditPassword ? 'text' : 'password'}
                        value={editPassword}
                        onChange={(e) => {
                          setEditPassword(e.target.value);
                          setSaveMessage('');
                        }}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowEditPassword((prev) => !prev)}
                        aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                      >
                        {showEditPassword ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Save Changes
                  </button>
                </form>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
