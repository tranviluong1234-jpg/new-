import React, { useState } from 'react';
import { BellRing, Boxes, CalendarDays, CloudSun, Mic, Package, ShoppingCart } from 'lucide-react';
import { getBridge, isNativeAndroid } from '../utils/capacitorBridge';

type WidgetType = 'weather' | 'business' | 'assistant';

const WIDGETS: Array<{ id: WidgetType; title: string; description: string }> = [
  { id: 'weather', title: 'Thời gian & thời tiết', description: 'Đồng hồ, ngày dương/âm lịch, thời tiết và nút gọi trợ lý.' },
  { id: 'business', title: 'Điều hành kinh doanh', description: 'Số đơn hàng, tổng công nợ khách đang có trong danh sách và tổng số lượng tồn kho.' },
  { id: 'assistant', title: 'Trợ lý thông minh', description: 'Việc cần xử lý hôm nay, nhắc giao hàng và đối soát công nợ theo dữ liệu hiện tại.' },
];

export const HomeScreenWidgetsPicker: React.FC = () => {
  const [notice, setNotice] = useState('Chạm “Thêm widget” để gửi widget ra màn hình chính Android.');
  const [pending, setPending] = useState<WidgetType | null>(null);

  const requestPin = async (widgetType: WidgetType) => {
    if (pending) return;
    if (!isNativeAndroid()) {
      setNotice('Chức năng thêm widget chỉ có trên APK Android.');
      return;
    }
    const bridge = getBridge();
    if (!bridge?.requestPinHomeWidget) {
      setNotice('Bản APK hiện tại chưa có cầu nối thêm widget. Cần cập nhật APK sau khi build.');
      return;
    }
    setPending(widgetType);
    try {
      const result = await bridge.requestPinHomeWidget({ widgetType });
      if (!result?.supported) setNotice('Launcher trên thiết bị không hỗ trợ ghim widget trực tiếp. Anh có thể thêm thủ công từ danh sách Widget của màn hình chính.');
      else if (result.requested) setNotice(`Đã gửi yêu cầu thêm widget “${WIDGETS.find((item) => item.id === widgetType)?.title}”. Chọn vị trí trên màn hình chính để hoàn tất.`);
      else setNotice('Launcher chưa nhận yêu cầu ghim widget. Anh thử thêm thủ công từ danh sách Widget.');
    } catch (error) {
      setNotice(error instanceof Error ? `Không gửi được yêu cầu thêm widget: ${error.message}` : 'Không gửi được yêu cầu thêm widget.');
    } finally {
      setPending(null);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold">3 Widget Liquid Glass màn hình chính</h3>
          <p className="text-[11px] app-text-muted">Ba khung độc lập, bo góc và viền kính theo hình mẫu.</p>
        </div>
        <span className="rounded-full border border-sky-300/60 bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold text-sky-800">3 widget</span>
      </div>

      <div className="space-y-3">
        <article className="home-widget-preview home-widget-weather">
          <div className="min-w-0 flex-1">
            <div className="text-[30px] font-extrabold leading-none tracking-tight">16:50</div>
            <div className="mt-1 text-xs font-bold">Thứ 2, 21/12/2026</div>
            <div className="mt-2 inline-flex rounded-xl border border-white/80 bg-white/70 px-2.5 py-1 text-[10px] font-bold text-slate-800">Âm lịch · Lịch Việt Nam</div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center justify-center border-x border-white/70 px-2 text-center">
            <CloudSun className="h-11 w-11 text-sky-600 drop-shadow-md" />
            <span className="text-lg font-extrabold">--°C</span>
            <span className="text-[9px] font-bold">Thời tiết theo GPS</span>
          </div>
          <Mic className="home-widget-mic" />
          <button type="button" disabled={Boolean(pending)} onClick={() => void requestPin('weather')} className="home-widget-add">{pending === 'weather' ? 'Đang thêm…' : 'Thêm widget'}</button>
        </article>

        <article className="home-widget-preview home-widget-business">
          <Package className="h-[58px] w-[58px] shrink-0 text-blue-700 drop-shadow-md" />
          <div className="min-w-0 flex-1 border-l border-white/75 pl-3">
            <div className="text-sm font-extrabold tracking-tight">ĐIỀU HÀNH KINH DOANH</div>
            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
              <div className="home-widget-tile"><ShoppingCart className="mx-auto h-3.5 w-3.5"/><b>Đơn hàng</b><strong>0</strong></div>
              <div className="home-widget-tile"><span className="text-sm leading-none">◉</span><b>Công nợ</b><strong>0 đ</strong></div>
              <div className="home-widget-tile"><Boxes className="mx-auto h-3.5 w-3.5"/><b>Tồn kho</b><strong>0</strong></div>
            </div>
          </div>
          <Mic className="home-widget-mic" />
          <button type="button" disabled={Boolean(pending)} onClick={() => void requestPin('business')} className="home-widget-add">{pending === 'business' ? 'Đang thêm…' : 'Thêm widget'}</button>
        </article>

        <article className="home-widget-preview home-widget-assistant">
          <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-200 to-blue-500 text-blue-800 shadow-inner"><BellRing className="h-9 w-9" /></div>
          <div className="min-w-0 flex-1 border-l border-white/75 pl-3">
            <div className="text-sm font-extrabold">TRỢ LÝ THÔNG MINH</div>
            <div className="mt-1 inline-flex rounded-full border border-white/80 bg-white/70 px-3 py-1 text-[11px] font-extrabold text-blue-800"><CalendarDays className="mr-1.5 h-3.5 w-3.5"/> Việc cần xử lý hôm nay</div>
            <div className="mt-1 space-y-0.5 text-[10px] font-bold"><p>Nhắc: Kiểm tra đơn hàng mới</p><p>Nhắc: Đối soát công nợ</p></div>
          </div>
          <Mic className="home-widget-mic" />
          <button type="button" disabled={Boolean(pending)} onClick={() => void requestPin('assistant')} className="home-widget-add">{pending === 'assistant' ? 'Đang thêm…' : 'Thêm widget'}</button>
        </article>
      </div>
      <p role="status" className="text-[11px] app-text-muted">{notice}</p>
    </section>
  );
};
