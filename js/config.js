// =====================================================================
// CẤU HÌNH — sửa file này sau khi tạo dự án Firebase (xem README.md)
// =====================================================================

// 1) Dán cấu hình web app từ Firebase Console › Project settings › Your apps.
//    Để trống (apiKey rỗng) thì trang chạy ở CHẾ ĐỘ DEMO: dữ liệu mẫu lưu trong
//    trình duyệt, không cần đăng nhập Google.
export const firebaseConfig = {
  apiKey: 'AIzaSyD26KvFuBFsEOYHDATYudxchDOMole8i48',
  authDomain: 'lop-tieng-trung.firebaseapp.com',
  projectId: 'lop-tieng-trung',
  storageBucket: 'lop-tieng-trung.firebasestorage.app',
  messagingSenderId: '891942486515',
  appId: '1:891942486515:web:c19f90d18749726a31d286'
};

// 2) Email Google của giáo viên chủ lớp (toàn quyền). Viết thường.
//    Phải trùng với email trong firestore.rules.
export const OWNER_EMAIL = 'tranphuongtrangclc@gmail.com';

export const DEMO = !firebaseConfig.apiKey;

// 3) Website Pàngdá HSK (chỉ đọc kết quả học). Đây là địa chỉ và khoá công khai
//    (khoá "anon", vốn đã nằm trong mã của trang Pàngdá); dữ liệu được bảo vệ bằng RLS của Supabase.
export const PANGDA = {
  url: 'https://uvevytfgakbeiswlecfb.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV2ZXZ5dGZnYWtiZWlzd2xlY2ZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIzOTQ4OTAsImV4cCI6MjEwNzk3MDg5MH0.AuCvuOcxvVviRVauH2vDSEcfhMwtKfPHPVnKE_m01GA',
  siteUrl: 'https://ruoxichinese.github.io/hskpangda/',
  // Nơi đọc nội dung bài học (repo GitHub công khai của Pàngdá)
  dataUrl: 'https://raw.githubusercontent.com/ruoxichinese/hskpangda/main/src/data'
};
