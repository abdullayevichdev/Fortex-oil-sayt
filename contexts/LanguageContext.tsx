import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { translations, Language, TranslationKey } from '../translations';

interface LanguageContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: (key: TranslationKey, params?: Record<string, string>) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    // Saqlangan til birinchi chizishdayoq qo'llanadi (avval o'zbekcha chiqib, keyin almashib qolmaydi)
    const [language, setLanguageState] = useState<Language>(() => {
        try {
            const saved = localStorage.getItem('language');
            return saved === 'ru' || saved === 'uz' ? saved : 'uz';
        } catch {
            return 'uz';
        }
    });

    // Brauzer va ekran o'quvchilar uchun sahifa tili
    useEffect(() => {
        document.documentElement.lang = language === 'ru' ? 'ru' : 'uz';
    }, [language]);

    const setLanguage = (lang: Language) => {
        setLanguageState(lang);
        try { localStorage.setItem('language', lang); } catch { /* maxfiy rejim — faqat shu sessiyada */ }
    };

    const t = (key: TranslationKey, params?: Record<string, string>) => {
        let text = translations[language][key] || key;

        if (params) {
            Object.entries(params).forEach(([param, value]) => {
                text = text.replace(`{${param}}`, value);
            });
        }

        return text;
    };

    return (
        <LanguageContext.Provider value={{ language, setLanguage, t }}>
            {children}
        </LanguageContext.Provider>
    );
};

export const useLanguage = () => {
    const context = useContext(LanguageContext);
    if (context === undefined) {
        throw new Error('useLanguage must be used within a LanguageProvider');
    }
    return context;
};
