# 灯下有戏

《灯下有戏》是一款以皮影戏为主题的浏览器游戏。玩家从走位、举镜与接信学起，练成后可登台演《河灯三折》或《大闹天宫·鏖战通明殿》。

[在线游玩](https://jianwenjiuzhou.cloud/)

## 本地运行

需要 Python 3。在仓库根目录运行：

```sh
python preview.py --no-open
```

打开终端显示的本地地址，默认是 http://127.0.0.1:8763/。游戏无需安装前端依赖或配置 API 密钥。摄像头模式需要 HTTPS 或 localhost，并由浏览器授权；也可选择触控、鼠标或键盘。

## 操作

- 文戏为单手操影。键盘可用方向键走位，按页面提示按键举镜、接信和递信。
- 武戏用左手走位、右手蓄力后松开放棒。键盘用方向键走位，按住 J 蓄力、松开出棒，第三幕按住再松开 K 结印。

## 源码与素材

- [序幕样机](序幕样机/) 包含教学、文戏、武戏、角色动画和音效。
- [camera.js](camera.js) 使用本地 MediaPipe Hand Landmarker 处理手部关键点。
- [art](art/) 和 [audio](audio/) 保存游戏使用的图像和音轨；[音频署名与来源](audio/credits.txt) 记录第三方音频的作者及许可。
- [MediaPipe 的许可与说明](vendor/mediapipe/NOTICE.txt) 随运行文件保留。第三方资源遵循各自的许可。

手势回归测试：

```sh
node --test "序幕样机/tests/dual-gesture.test.mjs"
```
