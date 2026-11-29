/**
 * แหล่งข้อมูลกลางเพียงหนึ่งเดียวสำหรับการตั้งค่าฟอนต์ของทั้งโปรเจกต์
 * เก็บเฉพาะค่าการตั้งค่าเท่านั้น ห้ามเพิ่มฟังก์ชัน HTML, CSS หรือโค้ดประมวลผลในไฟล์นี้
 */
var FONT_CONFIG = {
  // ตั้งค่าเป็น true เพื่อใช้ฟอนต์ที่กำหนดด้านล่างแทนฟอนต์เริ่มต้นของระบบ
  overrideDefault: false,

  // แก้ไขชุดคำสั่ง CSS font-family ที่นี่เมื่อ overrideDefault เป็น true
  fontFamily: '"Noto Sans Thai", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',

  // แก้ไขลิงก์ Google Fonts stylesheet ที่นี่เมื่อ overrideDefault เป็น true
  googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap'
};
