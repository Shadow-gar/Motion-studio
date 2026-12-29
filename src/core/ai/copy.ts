import { createMatcher } from './text';

/** Placeholder copy per subject. Deliberately generic: no prices, numbers or claims the user did not make. */
export interface Copy {
  kicker: string;
  headline: string;
  subtitle: string;
  points: [string, string][];
  closing: string;
  button: string;
  /** Show the button even in a single-scene video. */
  sells?: boolean;
}

const CATALOG: (Copy & { words: string })[] = [
  { words: 'sinh nhật|birthday', kicker: 'Ngày đặc biệt', headline: 'Chúc mừng sinh nhật', subtitle: 'Tuổi mới thật nhiều niềm vui', points: [['Tuổi mới rạng rỡ', 'Mong mọi điều tốt đẹp đến với bạn'], ['Cùng chung vui', 'Một khoảnh khắc đáng nhớ'], ['Gửi trọn yêu thương', 'Luôn vui khỏe và hạnh phúc']], closing: 'Mừng tuổi mới', button: 'Gửi lời chúc' },
  { words: 'giáng sinh|noel|christmas', kicker: 'Mùa lễ hội', headline: 'Giáng sinh an lành', subtitle: 'Ấm áp bên những người thân yêu', points: [['Trao gửi yêu thương', 'Cho mùa lễ thêm trọn vẹn'], ['Cùng nhau sum vầy', 'Những phút giây ấm áp'], ['Niềm vui lan tỏa', 'Chúc bạn một mùa lễ đáng nhớ']], closing: 'Merry Christmas', button: 'Đón lễ cùng nhau' },
  { words: 'năm mới|tết|new year|giao thừa', kicker: 'Xuân đã về', headline: 'Chúc mừng năm mới', subtitle: 'An khang thịnh vượng, vạn sự như ý', points: [['Khởi đầu hanh thông', 'Một năm mới nhiều may mắn'], ['Gia đình sum vầy', 'Trọn niềm vui đầu năm'], ['Vạn điều như ý', 'Sức khỏe và bình an']], closing: 'Phúc lộc đầy nhà', button: 'Đón xuân' },
  { words: 'đám cưới|cưới|wedding|hôn lễ', kicker: 'Trân trọng báo hỷ', headline: 'Ngày chung đôi', subtitle: 'Rất hân hạnh được đón tiếp', points: [['Cùng chung lối', 'Một hành trình mới bắt đầu'], ['Trân trọng kính mời', 'Đến chung vui cùng chúng tôi'], ['Ngày trọng đại', 'Sự hiện diện của bạn là niềm vui']], closing: 'Hẹn gặp tại hôn lễ', button: 'Xem thiệp mời' },
  { words: 'khai trương|grand opening', kicker: 'Sắp ra mắt', headline: 'Tưng bừng khai trương', subtitle: 'Hân hạnh được chào đón bạn', points: [['Ghé thăm không gian mới', 'Chúng tôi đang đợi bạn'], ['Cùng chung vui', 'Hẹn gặp bạn tại đây'], ['Khởi đầu mới', 'Rất mong được phục vụ bạn']], closing: 'Hẹn gặp bạn', button: 'Ghé ngay', sells: true },
  { words: 'sale|khuyến mãi|giảm giá|ưu đãi|xả kho|black friday|flash sale|deal', kicker: 'Ưu đãi đặc biệt', headline: 'Sale hôm nay', subtitle: 'Đừng bỏ lỡ', points: [['Săn deal liền tay', 'Chọn ngay món bạn thích'], ['Ưu đãi dành cho bạn', 'Mua sắm thật vui'], ['Nhanh tay kẻo lỡ', 'Cơ hội đang chờ bạn']], closing: 'Chốt đơn thôi', button: 'Mua ngay', sells: true },
  { words: 'cà phê|cafe|coffee|trà sữa', kicker: 'Cà phê mỗi ngày', headline: 'Đậm vị khởi đầu', subtitle: 'Thưởng thức theo cách của bạn', points: [['Hương thơm gọi ngày mới', 'Một tách cho nhiều cảm hứng'], ['Góc quen của bạn', 'Nơi câu chuyện bắt đầu'], ['Pha bằng sự chăm chút', 'Cho từng phút giây thư thả']], closing: 'Hẹn bạn ở quán', button: 'Ghé quán hôm nay' },
  { words: 'món ăn|nhà hàng|quán ăn|đồ ăn|ẩm thực|food|bánh|phở|bún|pizza', kicker: 'Món ngon', headline: 'Vị ngon khó quên', subtitle: 'Thưởng thức cùng người thân', points: [['Thơm ngon nóng hổi', 'Chuẩn bị cho bạn tận hưởng'], ['Sum vầy bên nhau', 'Bữa ăn thêm trọn vẹn'], ['Chăm chút từng món', 'Trọn hương vị trên bàn ăn']], closing: 'Mời bạn thưởng thức', button: 'Đặt món ngay', sells: true },
  { words: 'du lịch|travel|tour|chuyến đi|biển|núi', kicker: 'Hành trình mới', headline: 'Đi để cảm nhận', subtitle: 'Mỗi chuyến đi là một câu chuyện', points: [['Cảnh đẹp chờ bạn', 'Mỗi khoảnh khắc đều đáng nhớ'], ['Đi cùng nhau', 'Thêm niềm vui trên mọi nẻo đường'], ['Góc nhìn mới', 'Lưu lại kỷ niệm của riêng bạn']], closing: 'Xách balo lên', button: 'Lên lịch ngay' },
  { words: 'khóa học|lớp học|tuyển sinh|đào tạo|học tiếng|dạy', kicker: 'Khóa học mới', headline: 'Học để tiến xa', subtitle: 'Bắt đầu từ hôm nay', points: [['Học qua thực hành', 'Từng bước rõ ràng'], ['Theo nhịp của bạn', 'Bắt đầu khi bạn sẵn sàng'], ['Cùng nhau tiến bộ', 'Mỗi ngày thêm một chút']], closing: 'Sẵn sàng chưa?', button: 'Đăng ký ngay', sells: true },
  { words: 'app|ứng dụng|phần mềm|công nghệ|website|startup|trí tuệ nhân tạo', kicker: 'Giải pháp số', headline: 'Công nghệ cho bạn', subtitle: 'Khám phá trải nghiệm mới', points: [['Gọn gàng, rõ ràng', 'Mọi thứ trong tầm tay'], ['Dễ bắt đầu', 'Chỉ vài bước đơn giản'], ['Đồng hành mỗi ngày', 'Để bạn tập trung vào điều chính']], closing: 'Trải nghiệm ngay hôm nay', button: 'Dùng thử ngay' },
  { words: 'thời trang|quần áo|giày|fashion|bộ sưu tập|mỹ phẩm', kicker: 'Bộ sưu tập mới', headline: 'Phong cách của bạn', subtitle: 'Tự tin thể hiện chất riêng', points: [['Chất riêng', 'Phối theo cách bạn muốn'], ['Tự tin mỗi ngày', 'Nổi bật một cách tự nhiên'], ['Dành riêng cho bạn', 'Chọn điều khiến bạn thấy vui']], closing: 'Chọn phong cách', button: 'Xem ngay', sells: true },
  { words: 'gym|thể thao|fitness|yoga|chạy bộ', kicker: 'Năng lượng', headline: 'Vận động mỗi ngày', subtitle: 'Bắt đầu từ buổi tập đầu tiên', points: [['Từng chút một', 'Tiến bộ qua mỗi buổi'], ['Tập cùng nhau', 'Thêm động lực mỗi ngày'], ['Khỏe theo cách riêng', 'Lắng nghe cơ thể bạn']], closing: 'Bắt đầu thôi', button: 'Tham gia ngay' },
  { words: 'bất động sản|căn hộ|nhà đất|chung cư', kicker: 'Không gian sống', headline: 'Tổ ấm mơ ước', subtitle: 'Nơi bạn muốn trở về', points: [['Sống trọn từng ngày', 'Cho những phút giây bình yên'], ['Không gian của bạn', 'Kể câu chuyện riêng'], ['Tận hưởng mỗi góc nhà', 'Dành cho những người thân yêu']], closing: 'Ghé xem không gian', button: 'Liên hệ tư vấn', sells: true },
  { words: 'kênh|youtube|channel|podcast|vlog', kicker: 'Chào mừng bạn', headline: 'Kênh của chúng ta', subtitle: 'Cùng khám phá nội dung mới', points: [['Nội dung mới', 'Theo dõi để không bỏ lỡ'], ['Cùng đồng hành', 'Để lại ý kiến của bạn'], ['Hẹn gặp lại', 'Còn nhiều điều thú vị phía trước']], closing: 'Đừng quên theo dõi', button: 'Đăng ký kênh', sells: true },
];

/** Used when the description names no subject. */
export const GENERIC: Copy = { kicker: 'Giới thiệu', headline: 'Ý tưởng của bạn', subtitle: 'Câu chuyện bắt đầu từ đây', points: [['Điều làm nên khác biệt', 'Chi tiết tạo nên ấn tượng'], ['Dành cho bạn', 'Được làm với sự chăm chút'], ['Khám phá thêm', 'Còn nhiều điều đang chờ']], closing: 'Cùng bắt đầu', button: 'Tìm hiểu thêm' };

export function pickCopy(input: string): Copy {
  const m = createMatcher(input);
  return CATALOG.find((entry) => m.has(entry.words)) ?? GENERIC;
}
