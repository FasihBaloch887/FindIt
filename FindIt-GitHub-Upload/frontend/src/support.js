// The administrator's public support contact, loaded once and shared by all pages.
import React from 'react';
import { api } from './api';

let contact = {
    whatsapp: '', email: ''
}, loading;
const listeners = new Set();
export function refreshSupport() {
    loading = api('support').then(value => {
        contact = value;
        listeners.forEach(update => update(value));
    }).catch(() => {
        // Without a contact the WhatsApp button simply stays hidden.
        loading = null;
    });
    return loading;
}
export function useSupport() {
    const [value, setValue] = React.useState(contact);
    React.useEffect(() => {
        listeners.add(setValue);
        setValue(contact);
        if (!loading)
            refreshSupport();
        return () => listeners.delete(setValue);
    }, []);
    return value;
}
export const supportLink = ({ whatsapp }, text = 'Assalam o alaikum, I need help with FindIt.') => whatsapp
    ? `https://wa.me/${whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
    : '';
