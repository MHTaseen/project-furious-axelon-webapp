import { FormEvent, useEffect, useState } from 'react';
import {
  BarChart3,
  Eye,
  EyeOff,
  Globe,
  LogOut,
  Moon,
  Package,
  Pencil,
  Plus,
  Ruler,
  Search,
  Settings,
  Sun,
  Tag,
  Trash2,
  User,
  UserPlus,
  Users,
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

interface ProductField {
  id: string;
  name: string;
  value: string;
}

interface Product {
  id: string;
  fields: ProductField[];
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
const CATEGORIES_STORAGE_KEY = 'furious_categories';
const SIZES_STORAGE_KEY = 'furious_sizes';

function loadStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function createEmptyField(): ProductField {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    name: '',
    value: '',
  };
}

function formatFirstCap(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

function formatFieldValue(fieldName: string, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (fieldName.trim().toLowerCase() === 'size') {
    return trimmed.toUpperCase();
  }
  return formatFirstCap(trimmed);
}

function loadProducts(): Product[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Product[]) : [];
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
  const [categories, setCategories] = useState<string[]>(() =>
    loadStringList(CATEGORIES_STORAGE_KEY)
  );
  const [sizes, setSizes] = useState<string[]>(() => loadStringList(SIZES_STORAGE_KEY));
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
    'home' | 'analytics' | 'products' | 'staff' | 'settings'
  >('home');
  const [activeProductsTab, setActiveProductsTab] = useState<
    'add-products' | 'all-products' | 'edit-product' | 'category' | 'size' | null
  >(null);
  const [categoryAction, setCategoryAction] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [editingCategoryIndex, setEditingCategoryIndex] = useState<number | null>(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState('');
  const [categoryError, setCategoryError] = useState('');

  const [sizeAction, setSizeAction] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [newSizeInput, setNewSizeInput] = useState('');
  const [editingSizeIndex, setEditingSizeIndex] = useState<number | null>(null);
  const [editingSizeValue, setEditingSizeValue] = useState('');
  const [sizeError, setSizeError] = useState('');
  const [productSearchInput, setProductSearchInput] = useState('');
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [mandatoryName, setMandatoryName] = useState('');
  const [mandatoryPrice, setMandatoryPrice] = useState('');
  const [mandatorySize, setMandatorySize] = useState('');
  const [mandatoryCategory, setMandatoryCategory] = useState('');
  const [mandatoryInStock, setMandatoryInStock] = useState('');
  const [productFields, setProductFields] = useState<ProductField[]>([]);
  const [productError, setProductError] = useState('');
  const [productMessage, setProductMessage] = useState('');
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProductFields, setEditProductFields] = useState<ProductField[]>([]);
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
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setSaveMessage('');
    setStaffError('');
    setStaffMessage('');
  };

  const handleOpenAnalytics = () => {
    setActivePage('analytics');
    setActiveProductsTab(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenProducts = () => {
    setActivePage('products');
    setActiveProductsTab(null);
    setProductSearchInput('');
    setProductSearchQuery('');
    setProductError('');
    setProductMessage('');
    setEditingProductId(null);
    setEditProductFields([]);
    setEditProductError('');
    setCategoryAction(null);
    setNewCategoryInput('');
    setEditingCategoryIndex(null);
    setCategoryError('');
    setSizeAction(null);
    setNewSizeInput('');
    setEditingSizeIndex(null);
    setSizeError('');
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleProductSearch = (e: FormEvent) => {
    e.preventDefault();
    setProductSearchQuery(productSearchInput.trim());
  };

  const handleOpenAddProductsTab = () => {
    setMandatoryName('');
    setMandatoryPrice('');
    setMandatorySize('');
    setMandatoryCategory('');
    setMandatoryInStock('');
    setProductFields([]);
    setProductError('');
    setProductMessage('');
    setActiveProductsTab('add-products');
  };

  const handleAddFieldRow = () => {
    setProductFields((prev) => [...prev, createEmptyField()]);
    setProductError('');
    setProductMessage('');
  };

  const handleRemoveFieldRow = (id: string) => {
    setProductFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setProductFields((prev) => prev.map((f) => (f.id === id ? { ...f, [key]: val } : f)));
    setProductError('');
    setProductMessage('');
  };

  const handleAddProduct = (e: FormEvent) => {
    e.preventDefault();
    if (
      !mandatoryName.trim() ||
      !mandatoryPrice.trim() ||
      !mandatorySize.trim() ||
      !mandatoryCategory.trim() ||
      !mandatoryInStock.trim()
    ) {
      setProductError('Name, Price, Size, Category, and In Stock are required.');
      setProductMessage('');
      return;
    }

    const baseId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const mandatoryFields: ProductField[] = [
      { id: `${baseId}-name`, name: 'Name', value: formatFieldValue('Name', mandatoryName) },
      { id: `${baseId}-price`, name: 'Price', value: formatFieldValue('Price', mandatoryPrice) },
      { id: `${baseId}-size`, name: 'Size', value: formatFieldValue('Size', mandatorySize) },
      {
        id: `${baseId}-category`,
        name: 'Category',
        value: formatFieldValue('Category', mandatoryCategory),
      },
      { id: `${baseId}-in-stock`, name: 'In Stock', value: mandatoryInStock.trim() },
    ];

    const extraFields = productFields
      .map((f) => {
        const cleanName = f.name.trim();
        const formattedName = cleanName ? formatFirstCap(cleanName) : '';
        return {
          ...f,
          name: formattedName,
          value: formatFieldValue(formattedName, f.value),
        };
      })
      .filter((f) => f.name !== '' || f.value !== '');

    const newProduct: Product = {
      id: baseId,
      fields: [...mandatoryFields, ...extraFields],
      createdAt: new Date().toISOString(),
    };

    const next = [...products, newProduct];
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    setMandatoryName('');
    setMandatoryPrice('');
    setMandatorySize('');
    setMandatoryCategory('');
    setMandatoryInStock('');
    setProductFields([]);
    setProductError('');
    setProductMessage('Product added.');
  };

  const handleOpenEditProductTab = () => {
    setEditingProductId(null);
    setEditProductFields([]);
    setEditProductError('');
    setActiveProductsTab('edit-product');
  };

  const handleStartEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setEditProductFields(
      product.fields.length > 0
        ? product.fields.map((f) => ({ ...f }))
        : [createEmptyField()]
    );
    setEditProductError('');
  };

  const handleCancelEditProduct = () => {
    setEditingProductId(null);
    setEditProductFields([]);
    setEditProductError('');
  };

  const handleAddEditFieldRow = () => {
    setEditProductFields((prev) => [...prev, createEmptyField()]);
    setEditProductError('');
  };

  const handleRemoveEditFieldRow = (id: string) => {
    setEditProductFields((prev) => (prev.length > 1 ? prev.filter((f) => f.id !== id) : prev));
  };

  const handleEditFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setEditProductFields((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        if (key === 'value' && f.name.trim().toLowerCase() === 'in stock') {
          return { ...f, value: val.replace(/[^0-9]/g, '') };
        }
        return { ...f, [key]: val };
      })
    );
    setEditProductError('');
  };

  const handleSaveEditedProduct = (e: FormEvent, productId: string) => {
    e.preventDefault();
    const cleaned = editProductFields
      .map((f) => {
        const cleanName = f.name.trim();
        const formattedName = cleanName ? formatFirstCap(cleanName) : '';
        return {
          ...f,
          name: formattedName,
          value: formatFieldValue(formattedName, f.value),
        };
      })
      .filter((f) => f.name !== '' || f.value !== '');

    if (cleaned.length === 0) {
      setEditProductError('Add at least one field with a value.');
      return;
    }

    const next = products.map((p) => (p.id === productId ? { ...p, fields: cleaned } : p));
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    setEditingProductId(null);
    setEditProductFields([]);
    setEditProductError('');
  };

  const handleDeleteProduct = (productId: string) => {
    const next = products.filter((p) => p.id !== productId);
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    if (editingProductId === productId) {
      setEditingProductId(null);
      setEditProductFields([]);
      setEditProductError('');
    }
  };

  // Category handlers
  const handleOpenCategoryTab = () => {
    setActiveProductsTab('category');
    setCategoryAction(null);
    setNewCategoryInput('');
    setEditingCategoryIndex(null);
    setCategoryError('');
  };

  const handleAddCategory = (e: FormEvent) => {
    e.preventDefault();
    const formatted = formatFirstCap(newCategoryInput);
    if (!formatted) {
      setCategoryError('Enter a category name.');
      return;
    }
    if (categories.some((c) => c.toLowerCase() === formatted.toLowerCase())) {
      setCategoryError('This category already exists.');
      return;
    }
    const next = [...categories, formatted];
    setCategories(next);
    localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(next));
    setNewCategoryInput('');
    setCategoryError('');
  };

  const handleSaveEditCategory = (e: FormEvent, index: number) => {
    e.preventDefault();
    const formatted = formatFirstCap(editingCategoryValue);
    if (!formatted) {
      setCategoryError('Enter a category name.');
      return;
    }
    if (categories.some((c, i) => i !== index && c.toLowerCase() === formatted.toLowerCase())) {
      setCategoryError('This category already exists.');
      return;
    }
    const next = categories.map((c, i) => (i === index ? formatted : c));
    setCategories(next);
    localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(next));
    setEditingCategoryIndex(null);
    setEditingCategoryValue('');
    setCategoryError('');
  };

  const handleDeleteCategory = (index: number) => {
    const next = categories.filter((_, i) => i !== index);
    setCategories(next);
    localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(next));
    if (editingCategoryIndex === index) {
      setEditingCategoryIndex(null);
      setEditingCategoryValue('');
    }
    setCategoryError('');
  };

  // Size handlers
  const handleOpenSizeTab = () => {
    setActiveProductsTab('size');
    setSizeAction(null);
    setNewSizeInput('');
    setEditingSizeIndex(null);
    setSizeError('');
  };

  const handleAddSize = (e: FormEvent) => {
    e.preventDefault();
    const formatted = newSizeInput.trim().toUpperCase();
    if (!formatted) {
      setSizeError('Enter a size.');
      return;
    }
    if (sizes.some((s) => s.toUpperCase() === formatted)) {
      setSizeError('This size already exists.');
      return;
    }
    const next = [...sizes, formatted];
    setSizes(next);
    localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(next));
    setNewSizeInput('');
    setSizeError('');
  };

  const handleSaveEditSize = (e: FormEvent, index: number) => {
    e.preventDefault();
    const formatted = editingSizeValue.trim().toUpperCase();
    if (!formatted) {
      setSizeError('Enter a size.');
      return;
    }
    if (sizes.some((s, i) => i !== index && s.toUpperCase() === formatted)) {
      setSizeError('This size already exists.');
      return;
    }
    const next = sizes.map((s, i) => (i === index ? formatted : s));
    setSizes(next);
    localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(next));
    setEditingSizeIndex(null);
    setEditingSizeValue('');
    setSizeError('');
  };

  const handleDeleteSize = (index: number) => {
    const next = sizes.filter((_, i) => i !== index);
    setSizes(next);
    localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(next));
    if (editingSizeIndex === index) {
      setEditingSizeIndex(null);
      setEditingSizeValue('');
    }
    setSizeError('');
  };

  const numberedProducts = products.map((product, index) => ({
    number: index + 1,
    product,
  }));

  const normalizedSearch = productSearchQuery.trim().toLowerCase();
  const filteredProducts = normalizedSearch
    ? numberedProducts.filter(({ number, product }) => {
        const searchable = [
          String(number),
          `#${number}`,
          ...product.fields.flatMap((f) => [f.name, f.value]),
        ]
          .join(' ')
          .toLowerCase();
        return normalizedSearch.split(/\s+/).every((term) => searchable.includes(term));
      })
    : numberedProducts;

  const handleOpenStaff = () => {
    setActivePage('staff');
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
            <form className="search-row" onSubmit={handleProductSearch}>
              <input
                type="text"
                className="search-input"
                value={productSearchInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setProductSearchInput(val);
                  setProductSearchQuery(val.trim());
                }}
                placeholder="Search products..."
                aria-label="Search products"
              />
              <button type="submit" className="search-btn">
                <Search />
                <span>Search</span>
              </button>
            </form>

            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'add-products' ? 'active' : ''}`}
                onClick={handleOpenAddProductsTab}
              >
                <Plus />
                <span>Add Products</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'all-products' ? 'active' : ''}`}
                onClick={() => setActiveProductsTab('all-products')}
              >
                <Package />
                <span>All products</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'edit-product' ? 'active' : ''}`}
                onClick={handleOpenEditProductTab}
              >
                <Pencil />
                <span>Edit Product</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'category' ? 'active' : ''}`}
                onClick={handleOpenCategoryTab}
              >
                <Tag />
                <span>Category</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'size' ? 'active' : ''}`}
                onClick={handleOpenSizeTab}
              >
                <Ruler />
                <span>Size</span>
              </button>
            </div>

            {normalizedSearch && activeProductsTab !== 'edit-product' && (
              <section className="products-list">
                {filteredProducts.length === 0 ? (
                  <div className="search-empty">
                    No products found for &ldquo;{productSearchQuery}&rdquo;.
                  </div>
                ) : (
                  filteredProducts.map(({ number, product }) => (
                    <div key={product.id} className="product-row">
                      <span className="product-number">{number}</span>
                      <div className="product-fields">
                        {product.fields.map((field) => (
                          <div key={field.id} className="product-field-chip">
                            {field.name && (
                              <span className="product-field-key">{field.name}:</span>
                            )}
                            <span className="product-field-val">{field.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </section>
            )}

            {!normalizedSearch && activeProductsTab === 'add-products' && (
              <section className="account-card product-form-card">
                <h2 className="account-title">Add Products</h2>

                <form className="auth-form" onSubmit={handleAddProduct}>
                  {productError && <div className="auth-error">{productError}</div>}
                  {productMessage && <div className="save-success">{productMessage}</div>}

                  <label className="auth-field">
                    <span>Name *</span>
                    <input
                      type="text"
                      value={mandatoryName}
                      onChange={(e) => {
                        setMandatoryName(e.target.value);
                        setProductError('');
                        setProductMessage('');
                      }}
                      placeholder="Enter product name"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Price *</span>
                    <input
                      type="text"
                      value={mandatoryPrice}
                      onChange={(e) => {
                        setMandatoryPrice(e.target.value);
                        setProductError('');
                        setProductMessage('');
                      }}
                      placeholder="Enter price"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Size *</span>
                    <select
                      className="auth-select"
                      value={mandatorySize}
                      onChange={(e) => {
                        setMandatorySize(e.target.value);
                        setProductError('');
                        setProductMessage('');
                      }}
                      required
                    >
                      <option value="">
                        {sizes.length > 0 ? 'Select size' : 'No sizes added yet (add in Size tab)'}
                      </option>
                      {sizes.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="auth-field">
                    <span>Category *</span>
                    <select
                      className="auth-select"
                      value={mandatoryCategory}
                      onChange={(e) => {
                        setMandatoryCategory(e.target.value);
                        setProductError('');
                        setProductMessage('');
                      }}
                      required
                    >
                      <option value="">
                        {categories.length > 0
                          ? 'Select category'
                          : 'No categories added yet (add in Category tab)'}
                      </option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="auth-field">
                    <span>In Stock *</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={mandatoryInStock}
                      onChange={(e) => {
                        setMandatoryInStock(e.target.value.replace(/[^0-9]/g, ''));
                        setProductError('');
                        setProductMessage('');
                      }}
                      placeholder="Enter stock quantity (numbers only)"
                      required
                    />
                  </label>

                  {productFields.length > 0 && (
                    <div className="dynamic-fields">
                      {productFields.map((field, index) => (
                        <div key={field.id} className="dynamic-field-row">
                          <input
                            type="text"
                            className="field-input"
                            value={field.name}
                            onChange={(e) => handleFieldChange(field.id, 'name', e.target.value)}
                            placeholder={`Extra field ${index + 1} name`}
                            aria-label={`Extra field ${index + 1} name`}
                          />
                          <input
                            type="text"
                            className="field-input"
                            value={field.value}
                            onChange={(e) => handleFieldChange(field.id, 'value', e.target.value)}
                            placeholder="Value"
                            aria-label={`Extra field ${index + 1} value`}
                          />
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() => handleRemoveFieldRow(field.id)}
                            aria-label="Remove field"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button type="button" className="add-field-btn" onClick={handleAddFieldRow}>
                    <Plus />
                    <span>Add Field</span>
                  </button>

                  <button type="submit" className="auth-submit">
                    Add Product
                  </button>
                </form>
              </section>
            )}

            {!normalizedSearch && activeProductsTab === 'all-products' && (
              <section className="products-list">
                {numberedProducts.length === 0 ? (
                  <div className="search-empty">No products added yet.</div>
                ) : (
                  numberedProducts.map(({ number, product }) => (
                    <div key={product.id} className="product-row">
                      <span className="product-number">{number}</span>
                      <div className="product-fields">
                        {product.fields.map((field) => (
                          <div key={field.id} className="product-field-chip">
                            {field.name && (
                              <span className="product-field-key">{field.name}:</span>
                            )}
                            <span className="product-field-val">{field.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </section>
            )}

            {activeProductsTab === 'edit-product' && (
              <section className="products-list">
                {filteredProducts.length === 0 ? (
                  <div className="search-empty">
                    {normalizedSearch
                      ? `No products found for "${productSearchQuery}".`
                      : 'No products added yet.'}
                  </div>
                ) : (
                  filteredProducts.map(({ number, product }) => {
                    const isEditing = editingProductId === product.id;

                    if (isEditing) {
                      return (
                        <form
                          key={product.id}
                          className="product-edit-card"
                          onSubmit={(e) => handleSaveEditedProduct(e, product.id)}
                        >
                          <div className="product-edit-header">
                            <span className="product-number">{number}</span>
                            <span className="product-edit-label">Editing Product</span>
                          </div>

                          {editProductError && <div className="auth-error">{editProductError}</div>}

                          <div className="dynamic-fields">
                            {editProductFields.map((field, index) => (
                              <div key={field.id} className="dynamic-field-row">
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.name}
                                  onChange={(e) =>
                                    handleEditFieldChange(field.id, 'name', e.target.value)
                                  }
                                  placeholder={`Field ${index + 1} name`}
                                  aria-label={`Field ${index + 1} name`}
                                />
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.value}
                                  onChange={(e) =>
                                    handleEditFieldChange(field.id, 'value', e.target.value)
                                  }
                                  placeholder="Value"
                                  aria-label={`Field ${index + 1} value`}
                                />
                                {editProductFields.length > 1 && (
                                  <button
                                    type="button"
                                    className="remove-field-btn"
                                    onClick={() => handleRemoveEditFieldRow(field.id)}
                                    aria-label="Remove field"
                                  >
                                    <Trash2 />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>

                          <button
                            type="button"
                            className="add-field-btn"
                            onClick={handleAddEditFieldRow}
                          >
                            <Plus />
                            <span>Add Field</span>
                          </button>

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
                        </form>
                      );
                    }

                    return (
                      <div key={product.id} className="product-row product-row-editable">
                        <span className="product-number">{number}</span>
                        <div className="product-fields">
                          {product.fields.map((field) => (
                            <div key={field.id} className="product-field-chip">
                              {field.name && (
                                <span className="product-field-key">{field.name}:</span>
                              )}
                              <span className="product-field-val">{field.value}</span>
                            </div>
                          ))}
                        </div>
                        <div className="product-row-actions">
                          <button
                            type="button"
                            className="product-action-btn"
                            onClick={() => handleStartEditProduct(product)}
                          >
                            <Pencil />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            className="product-action-btn product-delete-btn"
                            onClick={() => handleDeleteProduct(product.id)}
                          >
                            <Trash2 />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </section>
            )}

            {!normalizedSearch && activeProductsTab === 'category' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${categoryAction === 'add' ? 'active' : ''}`}
                    onClick={() => {
                      setCategoryAction('add');
                      setEditingCategoryIndex(null);
                      setCategoryError('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${categoryAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setCategoryAction('edit');
                      setEditingCategoryIndex(null);
                      setCategoryError('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      categoryAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setCategoryAction('delete');
                      setEditingCategoryIndex(null);
                      setCategoryError('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col">
                  {categoryError && <div className="auth-error">{categoryError}</div>}

                  {categoryAction === 'add' && (
                    <form className="manage-add-form" onSubmit={handleAddCategory}>
                      <input
                        type="text"
                        className="field-input"
                        value={newCategoryInput}
                        onChange={(e) => {
                          setNewCategoryInput(e.target.value);
                          setCategoryError('');
                        }}
                        placeholder="Enter category name"
                        required
                      />
                      <button type="submit" className="product-save-btn">
                        Add
                      </button>
                    </form>
                  )}

                  {categories.length === 0 ? (
                    <div className="search-empty">No categories added yet.</div>
                  ) : (
                    <div className="manage-items-list">
                      {categories.map((cat, index) => (
                        <div key={cat} className="manage-item-row">
                          <span className="product-number">{index + 1}</span>
                          {categoryAction === 'edit' && editingCategoryIndex === index ? (
                            <form
                              className="manage-inline-edit"
                              onSubmit={(e) => handleSaveEditCategory(e, index)}
                            >
                              <input
                                type="text"
                                className="field-input"
                                value={editingCategoryValue}
                                onChange={(e) => {
                                  setEditingCategoryValue(e.target.value);
                                  setCategoryError('');
                                }}
                                required
                              />
                              <button type="submit" className="product-save-btn">
                                Save
                              </button>
                              <button
                                type="button"
                                className="product-cancel-btn"
                                onClick={() => {
                                  setEditingCategoryIndex(null);
                                  setCategoryError('');
                                }}
                              >
                                Cancel
                              </button>
                            </form>
                          ) : (
                            <>
                              <span className="manage-item-name">{cat}</span>
                              {categoryAction === 'edit' && (
                                <button
                                  type="button"
                                  className="product-action-btn"
                                  onClick={() => {
                                    setEditingCategoryIndex(index);
                                    setEditingCategoryValue(cat);
                                    setCategoryError('');
                                  }}
                                >
                                  <Pencil />
                                  <span>Edit</span>
                                </button>
                              )}
                              {categoryAction === 'delete' && (
                                <button
                                  type="button"
                                  className="product-action-btn product-delete-btn"
                                  onClick={() => handleDeleteCategory(index)}
                                >
                                  <Trash2 />
                                  <span>Delete</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {!normalizedSearch && activeProductsTab === 'size' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${sizeAction === 'add' ? 'active' : ''}`}
                    onClick={() => {
                      setSizeAction('add');
                      setEditingSizeIndex(null);
                      setSizeError('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${sizeAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setSizeAction('edit');
                      setEditingSizeIndex(null);
                      setSizeError('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      sizeAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setSizeAction('delete');
                      setEditingSizeIndex(null);
                      setSizeError('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col">
                  {sizeError && <div className="auth-error">{sizeError}</div>}

                  {sizeAction === 'add' && (
                    <form className="manage-add-form" onSubmit={handleAddSize}>
                      <input
                        type="text"
                        className="field-input"
                        value={newSizeInput}
                        onChange={(e) => {
                          setNewSizeInput(e.target.value);
                          setSizeError('');
                        }}
                        placeholder="Enter size (saved in ALL CAPS)"
                        required
                      />
                      <button type="submit" className="product-save-btn">
                        Add
                      </button>
                    </form>
                  )}

                  {sizes.length === 0 ? (
                    <div className="search-empty">No sizes added yet.</div>
                  ) : (
                    <div className="manage-items-list">
                      {sizes.map((size, index) => (
                        <div key={size} className="manage-item-row">
                          <span className="product-number">{index + 1}</span>
                          {sizeAction === 'edit' && editingSizeIndex === index ? (
                            <form
                              className="manage-inline-edit"
                              onSubmit={(e) => handleSaveEditSize(e, index)}
                            >
                              <input
                                type="text"
                                className="field-input"
                                value={editingSizeValue}
                                onChange={(e) => {
                                  setEditingSizeValue(e.target.value);
                                  setSizeError('');
                                }}
                                required
                              />
                              <button type="submit" className="product-save-btn">
                                Save
                              </button>
                              <button
                                type="button"
                                className="product-cancel-btn"
                                onClick={() => {
                                  setEditingSizeIndex(null);
                                  setSizeError('');
                                }}
                              >
                                Cancel
                              </button>
                            </form>
                          ) : (
                            <>
                              <span className="manage-item-name">{size}</span>
                              {sizeAction === 'edit' && (
                                <button
                                  type="button"
                                  className="product-action-btn"
                                  onClick={() => {
                                    setEditingSizeIndex(index);
                                    setEditingSizeValue(size);
                                    setSizeError('');
                                  }}
                                >
                                  <Pencil />
                                  <span>Edit</span>
                                </button>
                              )}
                              {sizeAction === 'delete' && (
                                <button
                                  type="button"
                                  className="product-action-btn product-delete-btn"
                                  onClick={() => handleDeleteSize(index)}
                                >
                                  <Trash2 />
                                  <span>Delete</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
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
