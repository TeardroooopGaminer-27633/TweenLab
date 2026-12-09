TweenLab — Web & Desktop Animation Studio

TweenLab is a classic Flash-inspired 2D vector and keyframe animation studio built by TearDropGaming. Designed for speed, simplicity, and creative freedom, TweenLab runs both on the web and as a standalone Windows desktop application.

Philosophy: 100% Free & Unrestricted

No Ads

No Paywalled Features

No Subscriptions

Every drawing tool, timeline feature, easing curve, and export format is completely free for everyone. If you enjoy using TweenLab and want to support ongoing development, voluntary donations are always appreciated!

Features (v1.0.0)

Standalone Windows Desktop App: Packaged as a native Windows (x64) executable—no browser or local server setup required.

Drawing & Stage Tools: Selection, Free Transform, Pen/Brush, Line, Rectangle, and Oval tools with stage zoom controls (Scene 1).

Multi-Layer Timeline (24 fps): Full support for Keyframes, Blank Keyframes, Frame management, Motion/Shape Tweens, Onion Skinning, Looping, and Camera controls.

Document & Object Inspector: Dedicated Properties and Library panels for inspecting and managing document settings, active tools, and stage objects.

Versatile Export & Publish Options: Export your animations directly as:

PNG & PNG Sequence

Video

JSON

HTML

Sprites + XML

Installation (Windows)

Go to the Releases page and download TweenLab.exe from the latest release assets.

Run the installer on Windows (x64).

Launch TweenLab from your Start Menu or Desktop shortcut and start animating!

Roadmap: What's Next for v2.0.0

TweenScript: A lightweight, human-readable scripting language built directly into TweenLab to control layers, keyframes, tweens, easing curves, and playback actions via code alongside the visual timeline.

fps 24
scene "Scene 1"

layer "Layer 1" {
    frame 1 {
        spawn circle "ball" at (120, 200) radius 30 fill "#00FF00"
    }
    frame 24 {
        tween "ball" to (520, 200) ease "easeInOutQuad"
    }
}


Support the Project

TweenLab is an independent project developed by TearDropGaming. If this tool helps you create animations, games, or videos, consider supporting development:

YouTube: Check out animations, devlogs, and updates from TearDropGaming.

License

Created by TearDropGaming.
