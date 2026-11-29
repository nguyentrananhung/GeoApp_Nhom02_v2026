import { useEffect, useRef, useState } from 'react';

const windowsPermission = 'Bật Dịch vụ vị trí và cho phép ứng dụng máy tính truy cập vị trí trong Cài đặt Windows.';

export async function requestCurrentLocation({ native, browser, browserEnabled = true } = {}) {
  try {
    if (native) {
      const result = await native.current();
      if (!result?.ok) {
        if (result?.reason === 'permission' || result?.reason === 'disabled') return { message: windowsPermission };
        if (result?.reason === 'timeout') return { message: 'Thiết bị phản hồi quá lâu. Hãy thử định vị lại.' };
        return { message: 'Windows chưa xác định được vị trí. Kiểm tra Dịch vụ vị trí trong Cài đặt rồi thử lại.' };
      }
      return validatePosition(result);
    }

    if (!browserEnabled) return { message: 'Định vị tự động trên Linux cần cấu hình GOOGLE_API_KEY.' };
    if (!browser) return { message: 'Thiết bị chưa có nguồn định vị khả dụng.' };
    const { coords } = await new Promise((resolve, reject) => {
      browser.getCurrentPosition(resolve, reject, { timeout: 12_000, maximumAge: 0 });
    });
    return validatePosition(coords);
  } catch (error) {
    if (error?.code === 1) return { message: 'Ứng dụng chưa được cấp quyền truy cập vị trí.' };
    if (error?.code === 3) return { message: 'Thiết bị phản hồi quá lâu. Hãy thử định vị lại.' };
    return { message: 'Chưa xác định được vị trí. Hãy thử lại hoặc chọn vị trí trên bản đồ.' };
  }
}

function validatePosition({ latitude, longitude, accuracy }) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return { message: 'Thiết bị chưa trả về tọa độ hợp lệ.' };
  }
  return { position: { latitude, longitude, accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null } };
}

export function useCurrentLocation() {
  const activeRequest = useRef(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => () => { activeRequest.current = null; }, []);

  function cancelLocation() {
    activeRequest.current = null;
    setLocating(false);
  }

  async function locate(onPosition, onMessage) {
    if (activeRequest.current) return;
    const request = {};
    activeRequest.current = request;
    setLocating(true);
    const result = await requestCurrentLocation({
      native: window.geoappLocation, browser: navigator.geolocation, browserEnabled: window.geoappBrowserLocationEnabled,
    });
    if (activeRequest.current !== request) return;
    cancelLocation();
    if (result.position) onPosition(result.position);
    else onMessage(result.message);
  }

  return { locating, locate, cancelLocation };
}
