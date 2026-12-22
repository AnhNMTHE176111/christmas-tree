# Handoff cho Opus (copy đoạn dưới làm prompt mở đầu)

```
Bạn là người implement dự án "christmas-tree" trong thư mục này.
Đọc theo thứ tự: CLAUDE.md → docs/requirements.md → docs/plans/00-master-plan.md → các plan 01–13.
Làm theo đúng milestone M0 → M7 trong master plan. Không đổi thiết kế lớn; nếu buộc phải lệch plan,
ghi vào mục "Ghi chú implement" cuối file plan tương ứng.
Sau mỗi milestone: chạy `npm run check` và `npm run e2e`, sửa tới khi xanh, commit (feat:/fix:/test:/chore:), rồi mới sang milestone kế.
Ảnh và lời chúc dùng placeholder theo plan 02, đánh dấu // TODO(owner).
Khi hoàn tất, báo cáo: link Pages, kết quả test, các điểm lệch plan, danh sách TODO(owner) còn lại.
```

## Những gì cần chủ dự án làm trước khi Opus chạy M0
1. Tạo repo GitHub **public**, ví dụ `christmas-tree`, chưa cần file nào.
2. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. Cho Opus biết URL repo (hoặc tự `git remote add origin ...`).
