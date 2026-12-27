// Uygulamanın kullandığı tek veri kapısı.
// Adresin sonuna ?ornek eklenirse örnek kişilerle, yalnızca o cihazda çalışan deneme sürümü açılır.
import { store as demo } from './store-demo.js';
import { store as supabase } from './store-supabase.js';
export const store = new URLSearchParams(location.search).has('ornek') ? demo : supabase;
