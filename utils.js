// small helpers
const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
const uid = () => Math.random().toString(36).slice(2,9);
const timeNowISO = () => new Date().toISOString();

// Simple base64 obfuscation helpers
function obfuscate(text){ try { return btoa(unescape(encodeURIComponent(text))); } catch(e) { return text; } }
function deobfuscate(text){ try { return decodeURIComponent(escape(atob(text))); } catch(e) { return text; } }
