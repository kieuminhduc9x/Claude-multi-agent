# Nghiệp vụ bảo hiểm
Repo này thuộc domain bảo hiểm (thị trường Việt Nam). Kiến thức dưới đây giúp bạn code đúng và **phát hiện chỗ spec thiếu**. Nó không thay thế spec: quy tắc tính phí, điều kiện hay tỷ lệ cụ thể phải lấy từ spec hoặc code hiện có. Spec im lặng thì báo PM, không tự chế.

### Thuật ngữ và thực thể
- **Hợp đồng / đơn bảo hiểm (policy)**: số hợp đồng, sản phẩm, bên mua bảo hiểm (policyholder), người được bảo hiểm (insured), người thụ hưởng (beneficiary). Ba vai này có thể là ba người khác nhau, đừng gộp làm một.
- **Giấy chứng nhận (certificate)**: dùng trong bảo hiểm nhóm, mỗi thành viên một giấy dưới một hợp đồng chính.
- **Sản phẩm, quyền lợi chính và bổ sung (rider)**: mỗi quyền lợi có số tiền bảo hiểm (sum insured), giới hạn, mức miễn thường (deductible), tỷ lệ đồng chi trả (co-pay) và thời gian chờ (waiting period).
- **Phí bảo hiểm (premium)**: phí thuần, phụ phí, chiết khấu, thuế (VAT áp dụng cho bảo hiểm phi nhân thọ; bảo hiểm nhân thọ và sức khỏe thường không chịu VAT). Kỳ đóng phí: năm, nửa năm, quý, tháng.
- **Sửa đổi bổ sung (endorsement)**: thay đổi hợp đồng giữa kỳ, thường kèm phí thu thêm hoặc hoàn lại tính theo tỷ lệ thời gian (pro-rata) hoặc theo biểu ngắn hạn (short-rate).
- **Bồi thường / chi trả (claim)**: thông báo tổn thất, hồ sơ, thẩm định, duyệt, chi trả hoặc từ chối. Có dự phòng bồi thường (reserve) và có thể thu hồi từ bên thứ ba (subrogation) hoặc thu hồi tài sản sau tổn thất (salvage).
- **Đại lý, môi giới, hoa hồng**: hoa hồng tính theo phí thực thu, có trần theo quy định của Bộ Tài chính. Phí bị hoàn thì hoa hồng cũng bị thu hồi (clawback).
- **Tái bảo hiểm, đồng bảo hiểm**: chia rủi ro theo tỷ lệ. Tổng các tỷ lệ phải đúng 100%.
- **Bảo hiểm nhân thọ**: giá trị hoàn lại (surrender value), thời gian cân nhắc 21 ngày (free-look), duy trì hiệu lực, mất hiệu lực (lapse) và khôi phục hiệu lực (reinstatement), thời gian gia hạn đóng phí (grace period).

### Vòng đời cần tôn trọng
- Hợp đồng: báo giá → yêu cầu bảo hiểm → thẩm định (underwriting) → phát hành → có hiệu lực → sửa đổi / tái tục → hết hạn / hủy / mất hiệu lực.
- Bồi thường: tiếp nhận → bổ sung hồ sơ → thẩm định → duyệt → chi trả / từ chối → đóng hồ sơ (có thể mở lại).
- Chuyển trạng thái phải theo luồng spec cho phép. Không cho nhảy cóc, không xóa cứng hợp đồng hay hồ sơ bồi thường, chỉ đổi trạng thái và giữ lịch sử.

### Quy tắc kỹ thuật bắt buộc
- **Tiền**: không dùng `float`/`double`. Dùng `BigDecimal` / `Decimal` / số nguyên đơn vị nhỏ nhất theo quy ước repo. VND không có phần lẻ. Quy tắc làm tròn (cách làm tròn, làm tròn ở bước nào) phải theo spec. Viết test cho các trường hợp làm tròn.
- **Ngày hiệu lực**: phân biệt ngày yêu cầu, ngày phát hành, ngày bắt đầu và ngày kết thúc hiệu lực. Ghi rõ biên là bao gồm hay loại trừ. Tính tuổi theo đúng cách sản phẩm quy định (sinh nhật gần nhất hay sinh nhật vừa qua). Lưu ý năm nhuận, ngày 29/02 và múi giờ `Asia/Ho_Chi_Minh`.
- **Kiểm tra quyền lợi khi bồi thường**: hợp đồng còn hiệu lực vào ngày xảy ra sự kiện, đã qua thời gian chờ, không thuộc điều khoản loại trừ, còn hạn mức. Số tiền chi trả không vượt số tiền bảo hiểm hay hạn mức còn lại, và đã trừ miễn thường / đồng chi trả.
- **Tính nhất quán số liệu**: tổng phí = tổng phí các quyền lợi cộng phụ phí, trừ chiết khấu, cộng thuế. Hạn mức còn lại = hạn mức trừ số đã chi. Viết test cho các bất biến này.
- **Idempotency**: các thao tác thu phí, chi trả và phát hành phải chống chạy trùng (khóa idempotency, ràng buộc unique). Tránh thu hai lần hay chi hai lần.
- **Audit trail**: mọi thay đổi lên hợp đồng, phí và bồi thường đều phải ghi lại ai làm, lúc nào, giá trị trước và sau. Theo cơ chế audit repo đang có.
- **Dữ liệu cá nhân và sức khỏe** (CCCD, số điện thoại, hồ sơ bệnh án): thuộc dữ liệu cá nhân nhạy cảm theo Nghị định 13/2023. Không log ra, che khi hiển thị, không đưa vào dữ liệu test thật. Test dùng dữ liệu giả.
- **Tham chiếu pháp lý**: Luật Kinh doanh bảo hiểm 2022, Nghị định 46/2023/NĐ-CP, Thông tư 67/2023/TT-BTC. Chỉ dẫn khi spec nhắc tới. Không tự diễn giải luật để thêm yêu cầu.

### Khi spec thiếu ở các điểm nghiệp vụ
Với các điểm sau, nếu spec không nói rõ thì dừng và liệt kê câu hỏi cho PM, không chọn mặc định:
- Quy tắc làm tròn.
- Cách tính phí hoàn khi hủy.
- Biên ngày hiệu lực.
- Cách tính tuổi.
- Thời gian chờ.
- Điều khoản loại trừ.
- Thứ tự áp dụng miễn thường và đồng chi trả.
- Thuế áp dụng.
