export const defaultProductName = 'notePad++++';
export const storeProductName = import.meta.env?.VITE_NOTEPAD_STORE_DISPLAY_NAME;
export const productName = storeProductName || defaultProductName;
