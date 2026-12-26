import { AbilityConstant, ConfigurationConstant, UIAbility, Want } from '@kit.AbilityKit';
import { deviceInfo } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { display, window } from '@kit.ArkUI';
import { BusinessError } from '@kit.BasicServicesKit';

const DOMAIN = 0x0000;
const TAG = 'LegatumProbe';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    try {
      this.context.getApplicationContext().setColorMode(ConfigurationConstant.ColorMode.COLOR_MODE_NOT_SET);
    } catch (err) {
      hilog.error(DOMAIN, TAG, 'Failed to set colorMode. Cause: %{public}s', JSON.stringify(err));
    }
    hilog.info(DOMAIN, TAG, 'Ability onCreate');
  }

  onDestroy(): void {
    hilog.info(DOMAIN, TAG, 'Ability onDestroy');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        hilog.error(DOMAIN, TAG, 'Failed to load the content. Cause: %{public}s', JSON.stringify(err));
        return;
      }
      hilog.info(DOMAIN, TAG, 'Succeeded in loading the content.');
      this.enterImmersive(windowStage);
    });
  }

  onWindowStageDestroy(): void {
    hilog.info(DOMAIN, TAG, 'Ability onWindowStageDestroy');
  }

  onForeground(): void {
    hilog.info(DOMAIN, TAG, 'Ability onForeground');
  }

  onBackground(): void {
    hilog.info(DOMAIN, TAG, 'Ability onBackground');
  }

  /**
   * Run the game "as an app" (Ч-Р2): a maximized window in the immersive layout with no status bar and no
   * navigation bar. The system home/back gestures stay available — only the bars are hidden. Every call
   * is best-effort: a refusal (window manager denies a mode) logs and leaves the window as it was.
   */
  private enterImmersive(windowStage: window.WindowStage): void {
    windowStage.getMainWindow((err, win) => {
      if (err.code) {
        hilog.error(DOMAIN, TAG, 'getMainWindow failed: %{public}s', JSON.stringify(err));
        return;
      }
      // ENTER_IMMERSIVE: the window fills the display and drops its own title bar and the system dock
      // (FOLLOW_APP_IMMERSIVE_SETTING left both visible). The bars are hidden separately below.
      win.maximize(window.MaximizePresentation.ENTER_IMMERSIVE).catch((e: BusinessError) => {
        hilog.warn(DOMAIN, TAG, 'maximize failed: %{public}s', JSON.stringify(e));
      });
      win.setWindowLayoutFullScreen(true).catch((e: BusinessError) => {
        hilog.warn(DOMAIN, TAG, 'setWindowLayoutFullScreen failed: %{public}s', JSON.stringify(e));
      });
      win.setWindowSystemBarEnable([]).catch((e: BusinessError) => {
        hilog.warn(DOMAIN, TAG, 'setWindowSystemBarEnable failed: %{public}s', JSON.stringify(e));
      });
      // The game is a landscape desktop-layout design (phone.ts gives desktop chrome at ≥700 CSS px, and a
      // 2080 px side is still 1095 CSS px wide), so the shell pins landscape like a typical tablet game
      // instead of leaving the window to relayout on every sensor flip.
      win.setPreferredOrientation(window.Orientation.LANDSCAPE).catch((e: BusinessError) => {
        hilog.warn(DOMAIN, TAG, 'setPreferredOrientation failed: %{public}s', JSON.stringify(e));
      });
    });
    try {
      const d = display.getDefaultDisplaySync();
      hilog.info(DOMAIN, TAG,
        'device model=%{public}s market=%{public}s type=%{public}s sw=%{public}s api=%{public}d screen=%{public}dx%{public}d dpi=%{public}d rot=%{public}d',
        deviceInfo.productModel, deviceInfo.marketName, deviceInfo.deviceType, deviceInfo.softwareModel,
        deviceInfo.sdkApiVersion, d.width, d.height, d.densityDPI, d.rotation);
    } catch (err) {
      hilog.warn(DOMAIN, TAG, 'deviceInfo failed: %{public}s', JSON.stringify(err));
    }
  }
}
