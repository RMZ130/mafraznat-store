/* بيانات المتجر الافتراضية (تُستخدم تلقائياً عند الاستضافة الثابتة بدون خادم) */
window.STORE_SEED_DATA = {
  "settings": {
    "storeName": "مطبخ أم فيصل للمفرزنات",
    "storeTagline": "مفرزنات بيتية محضرة يومياً بعناية ونظافة — جاهزة للقلي أو الفرن أو القلاية الهوائية",
    "storeLogoText": "أف",
    "logoImage": "",
    "heroImage": "images/hero_spread.jpg",
    "announcement": "التوصيل متاح يومياً داخل المدينة — التجهيز خلال 24 ساعة من تأكيد الطلب",
    "announcementEnabled": true,
    "whatsappNumber": "966500000000",
    "currency": "ر.س",
    "deliveryFee": 20,
    "freeDeliveryThreshold": 200,
    "allowPickup": true,
    "pickupAddress": "حي الياسمين — يُرسل الموقع الدقيق على الواتساب بعد تأكيد الطلب",
    "workingHours": "يومياً من 10 صباحاً إلى 10 مساءً",
    "prepNotice": "يمكنك الحجز المسبق للعزائم والمناسبات قبل 48 ساعة",
    "themeKey": "terracotta",
    "orderNotePlaceholder": "مثال: بدون حار، أو وقت التوصيل المناسب لك",
    "isOpen": true,
    "closedMessage": "المتجر متوقف مؤقتاً لاستقبال الطلبات — نعود لاستقبال طلباتكم قريباً"
  },
  "categories": [
    { "id": "cat-sambosa", "name": "السمبوسة", "sort": 1 },
    { "id": "cat-kibbeh", "name": "الكبة والمقليات", "sort": 2 },
    { "id": "cat-warak", "name": "ورق العنب", "sort": 3 },
    { "id": "cat-fatayer", "name": "الفطائر والمعجنات", "sort": 4 },
    { "id": "cat-boxes", "name": "بوكسات التوفير", "sort": 5 }
  ],
  "products": [
    {
      "id": "p-sambosa-meat",
      "categoryId": "cat-sambosa",
      "name": "سمبوسة لحم بلدي مفروم",
      "description": "محشوة باللحم المفروم الطازج مع البصل والبقدونس وبهارات البيت الخاصة، ملفوفة بعناية بعجينة رقيقة ومقرمشة.",
      "unit": "50 حبة (مفرزنة)",
      "price": 65,
      "oldPrice": 75,
      "badge": "الأكثر مبيعاً",
      "available": true,
      "image": "images/sambosa.jpg",
      "options": ["عجينة رقاق", "عجينة بيتي"]
    },
    {
      "id": "p-sambosa-chicken",
      "categoryId": "cat-sambosa",
      "name": "سمبوسة دجاج بالخضار والجبن",
      "description": "صدور دجاج متبلة مع فلفل رومي وجبن شيدر خفيف، مثالية للسفرة الرمضانية والعزائم.",
      "unit": "50 حبة (مفرزنة)",
      "price": 60,
      "oldPrice": null,
      "badge": "",
      "available": true,
      "image": "images/sambosa.jpg",
      "options": ["بدون حار", "حار خفيف"]
    },
    {
      "id": "p-kibbeh-meat",
      "categoryId": "cat-kibbeh",
      "name": "كبة شامية باللحم والصنوبر",
      "description": "عجينة برغل متماسكة لا تتفكك في القلي، بحشوة لحم متبلة مع دبس الرمان وصنوبر محمص.",
      "unit": "24 حبة (مفرزنة)",
      "price": 75,
      "oldPrice": 85,
      "badge": "مميز",
      "available": true,
      "image": "images/kibbeh.jpg",
      "options": ["حجم عادي", "ميني للتقديم (36 حبة)"]
    },
    {
      "id": "p-spring-rolls",
      "categoryId": "cat-kibbeh",
      "name": "سبرنق رول جبن وأعشاب",
      "description": "أصابع مقرمشة بحشوة خليط أجبان كريمية مع نعناع وبقدونس وحبة البركة — مناسبة جداً للقلاية الهوائية.",
      "unit": "40 حبة (مفرزنة)",
      "price": 50,
      "oldPrice": null,
      "badge": "مناسب للقلاية",
      "available": true,
      "image": "images/spring_rolls.jpg",
      "options": ["جبن كيري ونعناع", "دجاج صيني"]
    },
    {
      "id": "p-warak-enab",
      "categoryId": "cat-warak",
      "name": "ورق عنب مفرزن جاهز للطبخ",
      "description": "ملفوف يدوياً بإحكام بحشوة أرز مصري، طماطم، بقدونس، زيت زيتون وليمون طبيعي.",
      "unit": "50 حبة (مفرزنة)",
      "price": 65,
      "oldPrice": null,
      "badge": "طازج يومياً",
      "available": true,
      "image": "images/warak_enab.jpg",
      "options": ["بدبس الرمان", "حامض بالليمون"]
    },
    {
      "id": "p-fatayer-mix",
      "categoryId": "cat-fatayer",
      "name": "فطائر ميني مشكلة (مفرزنة)",
      "description": "تشكيلة فطائر منزلية بعجينة قطنية هشة: قوارب جبن، مثلثات سبانخ، وميني زعتر بزيت الزيتون.",
      "unit": "36 حبة",
      "price": 55,
      "oldPrice": null,
      "badge": "",
      "available": true,
      "image": "images/fatayer.jpg",
      "options": ["مشكل", "جبن فقط", "سبانخ وزعتر"]
    },
    {
      "id": "p-family-box",
      "categoryId": "cat-boxes",
      "name": "بوكس التشكيلة العائلية",
      "description": "بوكس متكامل يجمع أشهر الأصناف: 30 سمبوسة لحم + 15 كبة شامية + 25 سبرنق رول جبن + 25 ورق عنب.",
      "unit": "95 حبة متنوعة",
      "price": 175,
      "oldPrice": 210,
      "badge": "وفر 35 ر.س",
      "available": true,
      "image": "images/hero_spread.jpg",
      "options": ["بدون حار", "تشكيلة عادية"]
    }
  ]
};
