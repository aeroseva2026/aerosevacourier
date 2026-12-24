# Aero Seva International — Upload Guide

## इसमें क्या है
- Professional responsive homepage and customer tracking page
- Admin login, forgot password, mapping add/edit/delete
- Two-mode mapping: Tracking URL (iframe) and API-ready mode
- Manual shipment event entry
- UPS, FedEx, DHL, India Post, Astha, SSSI, 7 CEPL, M5C options
- Additive Supabase SQL migration; existing records are preserved

## Upload
1. पहले अपने GitHub repository का backup/ZIP डाउनलोड कर लें।
2. इस ZIP के अंदर की सभी files repository के `main` branch में upload/replace करें। Folder structure वैसा ही रखें।
3. Netlify में वही existing site और वही GitHub repository connected रखें। Publish directory `.` और functions directory `netlify/functions` रहने दें।
4. Netlify environment variables को न हटाएँ: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Values दोबारा डालने की जरूरत नहीं अगर वे पहले से मौजूद हैं।
5. Supabase SQL Editor में `supabase/schema.sql` पूरा चलाएँ। यह additive है; DROP या DELETE नहीं करता।
6. Netlify deploy पूरा होने पर `/admin/` खोलकर login करें।

## URL Mapping कैसे भरें
- Tracking Method: `Tracking URL (embed)`
- Tracking URL Template में पूरा HTTPS tracking URL डालें।
- जहाँ AWB नंबर आता है वहाँ `{awb}` लिखें। उदाहरण: `https://carrier.example/track?number={awb}`
- यदि आपने पूरा URL वास्तविक AWB के साथ परीक्षण किया है, तो पूरा URL भी डाल सकते हैं।
- ग्राहक केवल Aero Seva Bill Number डालेगा। सिस्टम mapping से AWB उठाकर URL में लगाएगा और iframe में खोलेगा।

## जरूरी सीमाएँ
- कुछ carrier websites iframe को security headers से block कर सकती हैं। ऐसा होने पर browser blank/error दिखा सकता है; इसे code से bypass नहीं किया जाता।
- API mode इस package में API-ready mapping path है, लेकिन वास्तविक live API के लिए प्रत्येक courier की official API credentials, approved endpoint, request/response format और Netlify server-side adapter जोड़ना होगा। इस package में नकली tracking data नहीं दिखाया जाता।
- API credentials केवल Netlify environment variables में रखें; Admin form में secrets या service-role key न डालें।
- URL-mode का iframe page external carrier content है; carrier के page पर उनका अपना branding/contact दिखाई दे सकता है, यह उनके webpage का हिस्सा है।

## Original Aero Seva logo
इस ZIP में आपका exact original logo उपलब्ध नहीं था। अपना original circular logo बिना edit किए `assets/logo.png` नाम से रखें। Homepage और Admin header उसे अपने आप दिखाएँगे। अभी placeholder artwork से logo recreate नहीं किया गया है।
