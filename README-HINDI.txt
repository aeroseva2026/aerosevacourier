AERO SEVA — EXISTING PROJECT REPLACEMENT PACKAGE

इस पैकेज में वेबसाइट, ग्राहक बिल-नंबर ट्रैकिंग पेज, एडमिन लॉगिन, पासवर्ड रिकवरी और केवल Bill Number + Service Provider + AWB Mapping वाला एडमिन पैनल है। इसमें Manual Status / Location / Event Update का कोई विकल्प नहीं है।

महत्वपूर्ण: यह पैकेज आपके मौजूदा GitHub TEST repository में अपलोड करने के लिए है। Production वेबसाइट या Production repository पर बिना जांचे अपलोड न करें। नया Netlify या Supabase project बनाने की जरूरत नहीं है।

1) ZIP को Extract करें। ZIP खोलने पर index.html, admin, assets, netlify, supabase, netlify.toml सीधे root में दिखेंगे। इनके ऊपर कोई अतिरिक्त nested project folder नहीं है।
2) GitHub में अपने TEST repository के root में पूरा content upload करें। GitHub web upload में folder nesting या बड़े upload की समस्या हो तो GitHub Desktop से existing repository में extracted files copy करके एक commit/push करें।
3) Netlify उसी repository से auto deploy करेगा। Publish directory '.' और functions directory 'netlify/functions' ही रखें।
4) Netlify में पहले से मौजूद environment variables ये होने चाहिए: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY. Service role key केवल Netlify environment variables में रहे, GitHub में कभी नहीं। ADMIN_EMAILS optional है; यदि set है तो उसमें admin email शामिल हो। नहीं है तो default admin email aeroseva2026@gmail.com है।
5) मौजूदा Supabase project के SQL Editor में supabase/schema.sql एक बार चलाएं। यह सिर्फ नई shipment_mappings table बनाता है; पुरानी tables को drop या modify नहीं करता।
6) Supabase Authentication में admin user पहले से बना होना चाहिए। Password recovery redirect के लिए अपने Supabase Auth URL Configuration में Redirect URLs में https://YOUR-TEST-SITE.netlify.app/admin/ जोड़ें।
7) Deploy के बाद /admin/ पर login करके Bill Number, Service Provider और AWB save करें। Customer home page पर Bill Number डालकर mapping देख सकता है।

LOGO:
इस ZIP में आधिकारिक लोगो को recreate नहीं किया गया है। अपने मौजूदा repository के assets/images में मौजूद exact original logo को logo.png नाम से रखें। वेबसाइट assets/images/logo.png को reference करती है। यदि मौजूदा repo में original logo पहले से है तो उसे delete/overwrite न करें।

LIVE STATUS:
इस version में customer को saved courier partner और AWB mapping दिखाई जाती है। UPS/FedEx/DHL आदि का live status/history तभी दिखेगा जब संबंधित carrier API/aggregator access और credentials उपलब्ध होंगे। कोई manual status update नहीं है।

SECURITY:
SUPABASE_SERVICE_ROLE_KEY को कभी HTML, JavaScript, GitHub या public config file में न डालें। यह केवल Netlify environment variables में रहे।
