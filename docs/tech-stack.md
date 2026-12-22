# Lựa chọn công nghệ (ADR-001, 2026-12-21)

## Quyết định

| Hạng mục | Chọn | Lý do ngắn |
|----------|------|-----------|
| Build tool | **Vite + TypeScript** | Dev nhanh, build tĩnh, deploy GitHub Pages dễ (`base` config). |
| 3D | **Three.js thuần** (không React Three Fiber) | Kiểm soát trực tiếp vòng render và hiệu năng; dự án nhỏ, một người làm; tránh overhead React trên mobile. |
| Cây thông | Particle / `InstancedMesh` sinh bằng code (hình nón xoắn ốc) + sprite đèn phát sáng | Giống tham khảo, nhẹ, không cần model nặng. |
| Thiệp trên cây | `Mesh` phẳng có texture ảnh thu nhỏ + số thứ tự, treo bằng dây mảnh. Khi mở → **overlay HTML/CSS** toàn màn hình | Chữ tiếng Việt trong DOM sắc nét, dễ layout 2 kiểu, dễ chỉnh font. |
| Hộp quà | Geometry dựng bằng code (thân + nắp + nơ) với màu/texture giấy gói khác nhau | Không phụ thuộc model ngoài; dễ tách mảng giấy để xé. |
| Hiệu ứng xé | Giấy gói chia 3 mảng; mỗi swipe đúng hướng → tween mảng bay ra + rơi; sau 3 lần nắp bật + particle pháo giấy | Đơn giản, chắc chắn chạy mượt. |
| Gesture | Tự viết trên Pointer Events: 1 ngón kéo = xoay; 2 ngón = pinch zoom; tap/double-tap bằng raycast | OrbitControls của Three không xử lý double-tap/ swipe hướng; tự viết gọn hơn. |
| Animation / tween | **GSAP** (bản free) | Camera fly-to, mở thiệp, xé giấy. Nhỏ, ổn định. |
| Âm thanh | **Howler.js** | Xử lý unlock audio trên iOS Safari, loop, sprite SFX. |
| Hậu kỳ | `UnrealBloomPass` ở cường độ thấp, bật/tắt theo `devicePixelRatio` | Tạo độ phát sáng "như game"; iPhone 14 Pro Max đủ sức. |
| Lưu trạng thái | `localStorage` (key có version) | Thiệp đã xem, map hộp→quà, hộp đã mở. |
| Deploy | **GitHub Pages** qua GitHub Actions (`vite build` → `gh-pages` branch hoặc artifact) | Theo yêu cầu. |
| Font | Google Fonts có tiếng Việt: tiêu đề **Dancing Script / Pacifico**, nội dung **Be Vietnam Pro** | Hỗ trợ dấu đầy đủ. |

## Cân nhắc đã loại

- **React Three Fiber + drei**: tiện nhưng thêm React vào một trang không có UI phức tạp; mobile Safari nhạy với GC. Loại.
- **Model GLB cây thông**: đẹp sẵn nhưng nặng, khó đạt phong cách particle lấp lánh. Loại.
- **Physics engine (cannon/rapier)** cho mảnh giấy: quá mức cần thiết. Dùng tween.
- **Babylon.js**: bundle lớn hơn, cộng đồng nhỏ hơn Three cho dạng trang này.

## Ngân sách hiệu năng (iPhone 14 Pro Max)

- 60 fps ổn định, DPR giới hạn 2.
- Particle cây ≤ 15 000 điểm; đèn ≤ 300 sprite; tuyết ≤ 1 500 điểm.
- Tổng asset tải lần đầu ≤ 6 MB (ảnh thiệp ≤ 200 KB/ảnh ở 1024px, nhạc ≤ 2 MB).
- Không có draw call > 100 ở khung hình thường.
