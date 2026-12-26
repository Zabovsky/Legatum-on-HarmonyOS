import { common } from '@kit.AbilityKit';
import { deviceInfo } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { webview } from '@kit.ArkWeb';
import { BusinessError } from '@kit.BasicServicesKit';
import { Want } from '@kit.AbilityKit';
import { display } from '@kit.ArkUI';

const DOMAIN = 0x0000;
const TAG = 'LegatumProbe';
const ORIGIN_HOST = 'legatum.local';
// The game's build lives at rawfile/web/ (tools/harmonyos/build-dist.mjs); the probe files stay at rawfile/.
const START_URL = 'https://legatum.local/web/index.html';

class ProbeBridge {
  report(payload: string): void {
    hilog.info(DOMAIN, TAG, 'PROBE_RESULT %{public}s', payload);
  }
}

/**
 * The game page's bridge (app/src/platform/app.ts, window.legatumHarmony). Two narrow methods: hand an outside
 * http(s) URL to the system browser (a credits or privacy link never navigates the WebView away from
 * `https://legatum.local`), and close the app when the page's menu asks (the autosave is already in IndexedDB).
 * Everything else the game plays is already inside the package.
 */
class HarmonyBridge {
  private context: common.UIAbilityContext | null = null;
  private deviceJson: string = '{}';

  init(context: common.UIAbilityContext): void {
    this.context = context;
    try {
      const d = display.getDefaultDisplaySync();
      // One JSON blob, read once by the page (app/src/platform/app.ts, harmonyDevice()) so the UI can
      // adapt to this tablet without hardcoding anything outside the HarmonyOS app.
      const info: Record<string, string | number> = {
        'productModel': deviceInfo.productModel,
        'marketName': deviceInfo.marketName,
        'deviceType': deviceInfo.deviceType,
        'sdkApiVersion': deviceInfo.sdkApiVersion,
        'screenWidth': d.width,
        'screenHeight': d.height,
        'densityDPI': d.densityDPI
      };
      this.deviceJson = JSON.stringify(info);
    } catch (err) {
      hilog.warn(DOMAIN, TAG, 'device() collect failed: %{public}s', JSON.stringify(err));
    }
    hilog.info(DOMAIN, TAG, 'device %{public}s', this.deviceJson);
  }

  device(): string {
    return this.deviceJson;
  }

  openExternal(url: string): void {
    if (url.length > 2048 || !(url.startsWith('http://') || url.startsWith('https://'))) {
      hilog.warn(DOMAIN, TAG, 'openExternal refused %{public}s', url.substring(0, 128));
      return;
    }
    if (this.context === null) {
      hilog.warn(DOMAIN, TAG, 'openExternal without context');
      return;
    }
    hilog.info(DOMAIN, TAG, 'openExternal %{public}s', url);
    const want: Want = {
      action: 'ohos.want.action.viewData',
      entities: ['entity.system.browser'],
      uri: url
    };
    this.context.startAbility(want).catch((err: BusinessError) => {
      hilog.warn(DOMAIN, TAG, 'openExternal failed %{public}s', JSON.stringify(err));
    });
  }

  exit(): void {
    if (this.context === null) {
      hilog.warn(DOMAIN, TAG, 'exit without context');
      return;
    }
    hilog.info(DOMAIN, TAG, 'exit');
    this.context.terminateSelf().catch((err: BusinessError) => {
      hilog.warn(DOMAIN, TAG, 'exit failed %{public}s', JSON.stringify(err));
    });
  }
}

@Entry
@Component
struct Index {
  controller: webview.WebviewController = new webview.WebviewController();
  probeBridge: ProbeBridge = new ProbeBridge();
  harmonyBridge: HarmonyBridge = new HarmonyBridge();
  private resMgr = (getContext(this) as common.UIAbilityContext).resourceManager;

  aboutToAppear(): void {
    this.harmonyBridge.init(getContext(this) as common.UIAbilityContext);
  }

  aboutToDisappear(): void {
    try {
      this.controller.deleteJavaScriptRegister('legatumProbe');
      this.controller.deleteJavaScriptRegister('legatumHarmony');
    } catch (err) {
      hilog.warn(DOMAIN, TAG, 'deleteJavaScriptRegister failed: %{public}s', JSON.stringify(err));
    }
  }

  build() {
    Column() {
      Web({ src: START_URL, controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .metaViewport(true)
        .fileAccess(false)
        // Raster <img> from the intercepted https origin counts as "online": with false the whole terrain
        // art never loads and New Game hangs on the LOADING plate forever (Ч-16, 2026-12-26). Foreign hosts
        // are still refused by onInterceptRequest, so no real network is touched.
        .onlineImageAccess(true)
        .geolocationAccess(false)
        .javaScriptProxy({
          object: this.probeBridge,
          name: 'legatumProbe',
          methodList: ['report'],
          controller: this.controller
        })
        .javaScriptProxy({
          object: this.harmonyBridge,
          name: 'legatumHarmony',
          methodList: ['openExternal', 'exit', 'device'],
          controller: this.controller
        })
        .onConsole((event: OnConsoleEvent) => {
          if (!event || !event.message) {
            return true;
          }
          const text: string = event.message.getMessage();
          hilog.info(DOMAIN, TAG, 'console %{public}s', text.length > 1024 ? text.substring(0, 1024) : text);
          return false;
        })
        // The page's window.confirm() (the "Выход из игры" menu row) never shows a system dialog by itself:
        // without this handler ArkWeb silently returns false and the game never quits (Ч-Р3, 2026-12-26).
        // We show our own dialog and resolve the pending confirm() from its buttons. The dialog message is
        // localized by the page; only the two button labels live here.
        .onConfirm((event: OnConfirmEvent) => {
          AlertDialog.show({
            message: event.message,
            autoCancel: false,
            alignment: DialogAlignment.Center,
            primaryButton: {
              value: 'Выйти',
              action: () => {
                event.result.handleConfirm();
              }
            },
            secondaryButton: {
              value: 'Отмена',
              action: () => {
                event.result.handleCancel();
              }
            }
          });
          return true;
        })
        .onInterceptRequest((event) => {
          if (!event) {
            return this.notFound('empty intercept event');
          }
          return this.handleIntercept(event.request.getRequestUrl());
        })
        .width('100%')
        .height('100%')
    }
    .width('100%')
    .height('100%')
  }

  private handleIntercept(requestUrl: string): WebResourceResponse {
    const parsed = this.parseLocalPath(requestUrl);
    hilog.info(DOMAIN, TAG, 'intercept %{public}s', parsed === null ? requestUrl : parsed);
    if (parsed === null) {
      hilog.info(DOMAIN, TAG, 'blocked foreign url %{public}s', requestUrl);
      return this.notFound('foreign host');
    }
    try {
      const bytes: Uint8Array = this.resMgr.getRawFileContentSync(parsed);
      const response = new WebResourceResponse();
      response.setResponseData(this.toArrayBuffer(bytes));
      response.setResponseEncoding('utf-8');
      response.setResponseMimeType(this.mimeFor(parsed));
      response.setResponseCode(200);
      response.setReasonMessage('OK');
      response.setResponseIsReady(true);
      return response;
    } catch (err) {
      hilog.warn(DOMAIN, TAG, 'rawfile miss %{public}s %{public}s', parsed, JSON.stringify(err));
      return this.notFound('missing rawfile');
    }
  }

  private parseLocalPath(requestUrl: string): string | null {
    const prefix = 'https://' + ORIGIN_HOST;
    if (!requestUrl.startsWith(prefix + '/') && requestUrl !== prefix) {
      return null;
    }
    let path = requestUrl.substring(prefix.length);
    const query = path.indexOf('?');
    if (query >= 0) {
      path = path.substring(0, query);
    }
    const hash = path.indexOf('#');
    if (hash >= 0) {
      path = path.substring(0, hash);
    }
    if (path.length === 0 || path === '/') {
      path = '/index.html';
    }
    if (!path.startsWith('/')) {
      return null;
    }
    const relative = path.substring(1);
    if (relative.length === 0 || relative.indexOf('..') >= 0 || relative.indexOf('\\') >= 0 ||
      relative.indexOf('\0') >= 0) {
      return null;
    }
    return relative;
  }

  private mimeFor(path: string): string {
    const lower = path.toLowerCase();
    if (lower.endsWith('.html')) {
      return 'text/html';
    }
    if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
      return 'text/javascript';
    }
    if (lower.endsWith('.css')) {
      return 'text/css';
    }
    if (lower.endsWith('.json')) {
      return 'application/json';
    }
    if (lower.endsWith('.wasm')) {
      return 'application/wasm';
    }
    if (lower.endsWith('.svg')) {
      return 'image/svg+xml';
    }
    if (lower.endsWith('.png')) {
      return 'image/png';
    }
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
      return 'image/jpeg';
    }
    if (lower.endsWith('.webp')) {
      return 'image/webp';
    }
    if (lower.endsWith('.woff2')) {
      return 'font/woff2';
    }
    if (lower.endsWith('.woff')) {
      return 'font/woff';
    }
    if (lower.endsWith('.ogg')) {
      return 'audio/ogg';
    }
    if (lower.endsWith('.mp3')) {
      return 'audio/mpeg';
    }
    if (lower.endsWith('.mp4')) {
      return 'video/mp4';
    }
    if (lower.endsWith('.txt')) {
      return 'text/plain';
    }
    return 'application/octet-stream';
  }

  private toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return copy.buffer;
  }

  private notFound(reason: string): WebResourceResponse {
    const response = new WebResourceResponse();
    response.setResponseData(reason);
    response.setResponseEncoding('utf-8');
    response.setResponseMimeType('text/plain');
    response.setResponseCode(404);
    response.setReasonMessage('Not Found');
    response.setResponseIsReady(true);
    return response;
  }
}
