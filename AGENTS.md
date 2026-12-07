# AGENTS.md — Quy Định Dành Cho AI Agent & Developer tại MT_GRMS_FRONTEND

> **Dự án**: MT_GRMS_FRONTEND (React 19 / TypeScript / Vite / TailwindCSS / Ant Design)

---

## 📌 QUY CHUẨN PHÁT TRIỂN & KIỂM THỬ

1. **Thiết kế giao diện & Component hóa**:
   - Tuân thủ Design System chuẩn KiotViet trong `.agents/rules/RULE_UI_DESIGN_SYSTEM.md` (Solid & Stable, bo tròn chuẩn theo loại phần tử, phông chữ `Be Vietnam Pro` & `JetBrains Mono`, icon SVG đơn sắc, cấm animation nhún nhảy vô tận).
   - Toàn bộ dropdown/select trong thanh lọc, form, modal và phân trang phải dùng component dùng chung `SelectDropdown` (không để thẻ `<select>` mặc định của trình duyệt hoặc danh sách option chưa CSS).
   - Bóc tách thẻ và khối UI thành component độc lập, đảm bảo phân quyền UI theo Role & Tenant isolation và đủ các trạng thái Loading / Empty / Error.
2. **Xác minh Build**:
   - Trước khi kết thúc thay đổi, chạy kiểm tra build thực tế:
     ```bash
     npm run build
     ```
   - Đảm bảo 0 lỗi TypeScript và 0 lỗi Vite bundle.
