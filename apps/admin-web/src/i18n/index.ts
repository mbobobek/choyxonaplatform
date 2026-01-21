import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import common from '../locales/uz-Latn/common.json';

const resources = {
  'uz-Latn': {
    common,
  },
};

void i18n.use(initReactI18next).init({
  resources,
  lng: 'uz-Latn',
  fallbackLng: 'uz-Latn',
  ns: ['common'],
  defaultNS: 'common',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
