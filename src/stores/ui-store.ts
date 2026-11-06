// ============================================================
// SmartSite AI – UI Store
// Theme (dark / light) and language (fr / en / ar) preferences
// persisted in localStorage and applied immediately to <html>.
// ============================================================
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'dark' | 'light';
export type Lang = 'fr' | 'en' | 'ar';

export interface UIState {
  theme: Theme;
  lang: Lang;
  setTheme: (t: Theme) => void;
  setLang: (l: Lang) => void;
  toggleTheme: () => void;
}

/** Apply theme class + dir + lang attribute to <html> immediately. */
function applyToDOM(theme: Theme, lang: Lang) {
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  root.classList.add(theme);
  root.setAttribute('lang', lang);
  root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  // Also set body data attribute so downstream CSS can key off it
  document.body.dataset['theme'] = theme;
  document.body.dataset['lang'] = lang;
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      lang: 'fr',

      setTheme: (theme) => {
        set({ theme });
        applyToDOM(theme, get().lang);
      },

      setLang: (lang) => {
        set({ lang });
        applyToDOM(get().theme, lang);
      },

      toggleTheme: () => {
        const next: Theme = get().theme === 'dark' ? 'light' : 'dark';
        set({ theme: next });
        applyToDOM(next, get().lang);
      },
    }),
    {
      name: 'smartsite_ui',
      // Re-apply on hydration (page reload)
      onRehydrateStorage: () => (state) => {
        if (state) applyToDOM(state.theme, state.lang);
      },
    }
  )
);

// ── i18n micro-engine ─────────────────────────────────────────
export type TranslationKey =
  // Login page
  | 'login.title' | 'login.subtitle' | 'login.email' | 'login.password'
  | 'login.submit' | 'login.demoAccess' | 'login.demoPassword' | 'login.demoNote'
  | 'login.tagline1' | 'login.tagline2' | 'login.taglineDesc'
  | 'login.stat.projects' | 'login.stat.employees' | 'login.stat.uptime' | 'login.stat.ai'
  | 'login.demoLabel' | 'login.register' | 'login.registerLink'
  // Common
  | 'common.loading' | 'common.cancel' | 'common.save' | 'common.delete' | 'common.confirm'
  | 'common.search' | 'common.filter' | 'common.export' | 'common.create' | 'common.edit'
  // Nav groups
  | 'nav.overview' | 'nav.management' | 'nav.operations' | 'nav.intelligence' | 'nav.administration'
  // Settings
  | 'settings.title' | 'settings.theme' | 'settings.language' | 'settings.dark' | 'settings.light';

type TranslationMap = Record<TranslationKey, string>;

const FR: TranslationMap = {
  'login.title': 'Connexion',
  'login.subtitle': 'Accédez à votre espace de gestion de chantier',
  'login.email': 'Email',
  'login.password': 'Mot de passe',
  'login.submit': 'Se connecter',
  'login.demoAccess': 'Accès démo rapide',
  'login.demoPassword': 'Mot de passe :',
  'login.demoNote': 'Version démo — Toutes les données sont simulées',
  'login.tagline1': 'La plateforme IA pour',
  'login.tagline2': 'gérer vos chantiers',
  'login.taglineDesc': "Pilotez vos projets de construction avec l'intelligence artificielle. Prédictions, analyses et recommandations en temps réel.",
  'login.stat.projects': 'Projets actifs',
  'login.stat.employees': 'Employés',
  'login.stat.uptime': 'Disponibilité',
  'login.stat.ai': 'Modules IA',
  'login.demoLabel': 'Accès démo rapide',
  'login.register': 'Entreprise cliente ?',
  'login.registerLink': 'Créer un accès portail',
  'common.loading': 'Chargement…',
  'common.cancel': 'Annuler',
  'common.save': 'Enregistrer',
  'common.delete': 'Supprimer',
  'common.confirm': 'Confirmer',
  'common.search': 'Rechercher',
  'common.filter': 'Filtrer',
  'common.export': 'Exporter',
  'common.create': 'Créer',
  'common.edit': 'Modifier',
  'nav.overview': 'APERÇU',
  'nav.management': 'GESTION',
  'nav.operations': 'OPÉRATIONS',
  'nav.intelligence': 'INTELLIGENCE',
  'nav.administration': 'ADMINISTRATION',
  'settings.title': 'Paramètres',
  'settings.theme': 'Thème',
  'settings.language': 'Langue',
  'settings.dark': 'Sombre',
  'settings.light': 'Clair',
};

const EN: TranslationMap = {
  'login.title': 'Sign in',
  'login.subtitle': 'Access your construction management workspace',
  'login.email': 'Email',
  'login.password': 'Password',
  'login.submit': 'Sign in',
  'login.demoAccess': 'Quick demo access',
  'login.demoPassword': 'Password:',
  'login.demoNote': 'Demo version — All data is simulated',
  'login.tagline1': 'The AI platform to',
  'login.tagline2': 'manage your sites',
  'login.taglineDesc': 'Drive your construction projects with artificial intelligence. Predictions, insights and recommendations in real time.',
  'login.stat.projects': 'Active projects',
  'login.stat.employees': 'Employees',
  'login.stat.uptime': 'Uptime',
  'login.stat.ai': 'AI modules',
  'login.demoLabel': 'Quick demo access',
  'login.register': 'Client company?',
  'login.registerLink': 'Create portal access',
  'common.loading': 'Loading…',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.confirm': 'Confirm',
  'common.search': 'Search',
  'common.filter': 'Filter',
  'common.export': 'Export',
  'common.create': 'Create',
  'common.edit': 'Edit',
  'nav.overview': 'OVERVIEW',
  'nav.management': 'MANAGEMENT',
  'nav.operations': 'OPERATIONS',
  'nav.intelligence': 'INTELLIGENCE',
  'nav.administration': 'ADMINISTRATION',
  'settings.title': 'Settings',
  'settings.theme': 'Theme',
  'settings.language': 'Language',
  'settings.dark': 'Dark',
  'settings.light': 'Light',
};

const AR: TranslationMap = {
  'login.title': 'تسجيل الدخول',
  'login.subtitle': 'الوصول إلى مساحة إدارة ورشة العمل الخاصة بك',
  'login.email': 'البريد الإلكتروني',
  'login.password': 'كلمة المرور',
  'login.submit': 'تسجيل الدخول',
  'login.demoAccess': 'وصول تجريبي سريع',
  'login.demoPassword': 'كلمة المرور:',
  'login.demoNote': 'نسخة تجريبية — جميع البيانات محاكاة',
  'login.tagline1': 'منصة الذكاء الاصطناعي',
  'login.tagline2': 'لإدارة مواقع البناء',
  'login.taglineDesc': 'قُد مشاريعك الإنشائية بالذكاء الاصطناعي. تنبؤات وتحليلات وتوصيات في الوقت الفعلي.',
  'login.stat.projects': 'مشاريع نشطة',
  'login.stat.employees': 'موظفون',
  'login.stat.uptime': 'التوفر',
  'login.stat.ai': 'وحدات الذكاء الاصطناعي',
  'login.demoLabel': 'وصول تجريبي سريع',
  'login.register': 'شركة عميل؟',
  'login.registerLink': 'إنشاء وصول بوابة',
  'common.loading': 'جارٍ التحميل…',
  'common.cancel': 'إلغاء',
  'common.save': 'حفظ',
  'common.delete': 'حذف',
  'common.confirm': 'تأكيد',
  'common.search': 'بحث',
  'common.filter': 'تصفية',
  'common.export': 'تصدير',
  'common.create': 'إنشاء',
  'common.edit': 'تعديل',
  'nav.overview': 'نظرة عامة',
  'nav.management': 'الإدارة',
  'nav.operations': 'العمليات',
  'nav.intelligence': 'الذكاء',
  'nav.administration': 'الإدارة العامة',
  'settings.title': 'الإعدادات',
  'settings.theme': 'المظهر',
  'settings.language': 'اللغة',
  'settings.dark': 'داكن',
  'settings.light': 'فاتح',
};

const TRANSLATIONS: Record<Lang, TranslationMap> = { fr: FR, en: EN, ar: AR };

/** React hook – returns a translator bound to the current language. */
export function useTranslation() {
  const lang = useUIStore(s => s.lang);
  const t = (key: TranslationKey): string => TRANSLATIONS[lang][key] ?? TRANSLATIONS['fr'][key] ?? key;
  return { t, lang };
}
