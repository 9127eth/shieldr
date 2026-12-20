import Phaser from 'phaser';
import { StorageManager } from '../storage';
import { AudioManager } from '../audio';
import { OrbitalArt } from '../art/OrbitalArt';
import { SKINS, selectSkin } from '../art/skins';
import { enterClassic, enterOrbit, viewError } from '../art/view';
import { menuLayout } from '../art/orbital/layout';
import { cubeIcon, orbitalButton, wordmark } from '../art/orbital/MenuArt';

export class MenuScene extends Phaser.Scene {
  private art!: OrbitalArt;
  private planetSprite!: Phaser.GameObjects.Image;
  private skinControls!: Phaser.GameObjects.Container;
  private cx = 0;
  private cy = 0;
  private logo?: Phaser.GameObjects.Graphics;
  private loadingView = false;
  private planetGfx!: Phaser.GameObjects.Graphics;
  private starField: { x: number; y: number; s: number; a: number; speed: number; twinkle: number }[] = [];
  private starFieldW = 0;
  private starFieldH = 0;
  private starDirX = 0;
  private starDirY = 1;
  private leaderboardContainer!: Phaser.GameObjects.Container;
  private leaderboardBackdrop!: Phaser.GameObjects.Rectangle;
  private aboutContainer!: Phaser.GameObjects.Container;
  private showingLB = false;
  private showingAbout = false;
  private aboutScrollY = 0;
  private aboutContent!: Phaser.GameObjects.Container;
  private aboutMask!: Phaser.Display.Masks.GeometryMask;
  private aboutMaskGfx!: Phaser.GameObjects.Graphics;
  private aboutBackdrop!: Phaser.GameObjects.Rectangle;
  private aboutScrollbar!: Phaser.GameObjects.Graphics;
  private aboutTotalH = 0;
  private aboutContentH = 0;
  private audio!: AudioManager;
  private isMobile = false;
  private aboutPanelW = 820;
  private aboutPanelH = 780;

  private titleText!: Phaser.GameObjects.Text;
  private subtitleText!: Phaser.GameObjects.Text;
  private menuButtons: Phaser.GameObjects.Container[] = [];
  private volText!: Phaser.GameObjects.Text;
  private nameText!: Phaser.GameObjects.Text;

  constructor() {
    super('MenuScene');
  }

  create() {
    this.showingLB = false;
    this.showingAbout = false;
    this.cx = this.scale.width / 2;
    this.cy = this.scale.height / 2;
    this.audio = AudioManager.getInstance();
    this.audio.enabled = StorageManager.getVolume();
    this.art = new OrbitalArt(this);
    this.isMobile = !this.sys.game.device.os.desktop || (!!this.art.view && (this.scale.width<844 || this.scale.height<780));
    this.planetSprite = this.art.image(this.cx, this.cy - 250, 'planet', 180, 1);
    if (!this.art.view) this.generateStars();
    this.planetGfx = this.add.graphics();

    this.titleText = this.add.text(this.cx, this.cy - 140, 'SHIELDR', {
      fontSize: '88px',
      fontFamily: '"Segoe UI", system-ui, sans-serif',
      fontStyle: 'bold',
      color: '#ffffff',
    } as any).setOrigin(0.5).setDepth(10);
    this.titleText.setLetterSpacing?.(4);
    this.titleText.setVisible(!this.art.view);
    this.logo = this.art.view ? wordmark(this) : undefined;
    this.titleText.setScale(Math.min(1, (this.scale.width - 32) / this.titleText.width));

    this.subtitleText = this.add.text(this.cx, this.cy - 82, this.art.view ? 'ORBITAL DEFENSE' : this.art.skin.theme, {
      fontSize: '14px',
      fontFamily: '"Segoe UI", system-ui, sans-serif',
      color: '#6a8aa8',
    } as any).setOrigin(0.5).setDepth(10);
    this.subtitleText.setLetterSpacing?.(6);

    this.menuButtons = [];
    const btnW = 260;
    const btnH = 44;
    const btnGap = 12;
    const firstBtnY = this.cy - 20;

    this.menuButtons.push(this.createBoxButton(this.cx, firstBtnY, btnW, btnH, '▶  COMPETITIVE', 0x4aa4ff, () => {
      if (this.loadingView) return;
      this.audio.playClick();
      this.scene.start('GameScene', { mode: 'competitive' });
    }));

    this.menuButtons.push(this.createBoxButton(this.cx, firstBtnY + (btnH + btnGap), btnW, btnH, '◎  PRACTICE', 0x4aa4ff, () => {
      if (this.loadingView) return;
      this.audio.playClick();
      this.scene.start('GameScene', { mode: 'practice' });
    }));

    this.menuButtons.push(this.createBoxButton(this.cx, firstBtnY + (btnH + btnGap) * 2, btnW, btnH, '☰  LEADERBOARD', 0x4aa4ff, () => {
      this.audio.playClick();
      this.toggleLeaderboard();
    }));

    this.menuButtons.push(this.createBoxButton(this.cx, firstBtnY + (btnH + btnGap) * 3, btnW, btnH, 'ⓘ  HOW TO PLAY', 0x4aa4ff, () => {
      this.audio.playClick();
      this.toggleAbout();
    }));

    const footerY = firstBtnY + (btnH + btnGap) * 3 + btnH / 2 + 28;

    this.volText = this.add.text(this.cx, footerY, this.audio.enabled ? '♫  SOUND: ON' : '♫  SOUND: OFF', {
      fontSize: '13px',
      fontFamily: '"Segoe UI", system-ui, sans-serif',
      color: '#556677',
    }).setOrigin(0.5).setDepth(10).setInteractive({ useHandCursor: true });

    this.volText.on('pointerdown', () => {
      this.audio.enabled = !this.audio.enabled;
      StorageManager.setVolume(this.audio.enabled);
      this.volText.setText(this.audio.enabled ? '♫  SOUND: ON' : '♫  SOUND: OFF');
      if (this.audio.enabled) this.audio.playClick();
    });
    this.volText.on('pointerover', () => this.volText.setColor('#aabbcc'));
    this.volText.on('pointerout', () => this.volText.setColor(this.art.view ? '#bbd7e9' : '#556677'));

    const currentName = StorageManager.getGuardianName();
    this.nameText = this.add.text(this.cx, footerY + 22, `✎  ${currentName}`, {
      fontSize: '13px',
      fontFamily: '"Segoe UI", system-ui, sans-serif',
      color: '#556677',
    }).setOrigin(0.5).setDepth(10).setInteractive({ useHandCursor: true });

    this.nameText.on('pointerdown', () => {
      this.audio.playClick();
      this.promptNameChange();
    });
    this.nameText.on('pointerover', () => this.nameText.setColor('#aabbcc'));
    this.nameText.on('pointerout', () => this.nameText.setColor(this.art.view ? '#bbd7e9' : '#556677'));

    this.createSkinSelector();
    this.buildLeaderboard();
    this.buildAbout();
    this.repositionUI();

    this.input.on('wheel', (_p: any, _gos: any, _dx: number, dy: number) => {
      if (this.showingAbout) {
        this.scrollAbout(dy * 0.5);
      }
    });

    if (this.isMobile) {
      let aboutDragY: number | null = null;
      this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (this.showingAbout) aboutDragY = p.y;
      });
      this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
        if (!this.showingAbout || aboutDragY === null) return;
        const dy = aboutDragY - p.y;
        aboutDragY = p.y;
        this.scrollAbout(dy);
      });
      this.input.on('pointerup', () => { aboutDragY = null; });
    }

    const onResize = (gs: Phaser.Structs.Size) => {
      this.cx = gs.width / 2;
      this.cy = gs.height / 2;
      this.repositionUI();
    };
    this.scale.on('resize', onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off('resize', onResize));
  }

  private createSkinSelector() {
    this.skinControls = this.add.container().setDepth(10);
    const controls = this.skinControls;
    const active = !!this.art.view;
    const fontFamily = 'system-ui, sans-serif';
    const caption = this.add.text(-66, -25, 'CLASSIC', {fontFamily, fontSize:'10px',color:'#a4bed2'})
      .setOrigin(.5).setLetterSpacing(2).setResolution(2);
    const enhanced = this.add.text(110,-25,'3D VIEW', {fontFamily,fontSize:'10px',color:'#70e9fb'})
      .setOrigin(.5).setLetterSpacing(2).setResolution(2);
    const message = this.add.text(0,40,viewError,{fontFamily,fontSize:'12px',color:'#ffca8f'}).setOrigin(.5).setResolution(2);
    controls.add([caption,enhanced,message]);

    const addChoice = (x: number, w: number, label: string, selected: boolean, is3D: boolean, cb: () => void) => {
      const bg = this.add.graphics().setPosition(x,4);
      const text = this.add.text(x+(is3D ? 11 : 0),4,label,{
        fontFamily, fontSize:'12px', fontStyle:'bold', color:selected ? '#e9fcff' : '#a1bacd',
      }).setOrigin(.5).setResolution(2);
      const draw = (hover: boolean) => {
        bg.clear().fillStyle(selected ? 0x164456 : hover ? 0x16374c : 0x091624,.94);
        bg.fillRoundedRect(-w/2,-19,w,38,5);
        bg.lineStyle(1,selected || hover || is3D ? 0x65e7ff : 0x416581,selected || hover ? 1 : .62);
        bg.strokeRoundedRect(-w/2,-19,w,38,5);
        if (is3D) cubeIcon(bg,-w/2+20,0,0x67edff);
        text.setColor(selected || hover ? '#e9fcff' : is3D ? '#70edff' : '#abc1d2');
      };
      draw(false);
      const hit = this.add.rectangle(x,4,w,38,0,0).setInteractive({useHandCursor:true});
      hit.on('pointerover',()=>draw(true)).on('pointerout',()=>draw(false));
      // A player can explicitly save the current Classic style after a 3D fallback.
      hit.on('pointerdown',()=>{ if (!this.loadingView && (!selected || viewError)) cb(); });
      controls.add([bg,text,hit]);
    };
    SKINS.forEach((skin,i) => {
      addChoice(i ? 2 : -109, i ? 78 : 128, skin.label, !active && this.art.skin.id===skin.id, false, () => {
        if (selectSkin(skin.id)) {
          enterClassic();
          this.scene.restart();
        }
      });
    });
    addChoice(112,122,'ORBITAL 3D',active,true,async () => {
      this.loadingView = true;
      message.setText('');
      enhanced.setText('LOADING…');
      const ready = await enterOrbit();
      this.loadingView = false;
      if (ready) this.scene.restart();
      else {
        enhanced.setText('3D VIEW');
        message.setText(viewError);
      }
    });
  }

  private repositionOrbitalMenu() {
    const { x, y, scale, portrait } = menuLayout(this.scale.width, this.scale.height);
    this.logo!.setPosition(x-172*scale,y-248*scale).setScale(scale*(portrait ? .814 : 1));
    this.subtitleText.setPosition(portrait ? x : x-170*scale,y-159*scale).setOrigin(portrait ? .5 : 0,.5)
      .setColor('#81eaff').setScale(scale).setResolution(2);
    this.menuButtons.forEach((btn,i) => btn.setPosition(x,y+(-93+i*66)*scale).setScale(scale));
    this.volText.setPosition(x-171*scale,y+161*scale).setOrigin(0,.5).setScale(scale).setResolution(2).setColor('#bbd7e9');
    this.nameText.setPosition(x+171*scale,y+161*scale).setOrigin(1,.5).setScale(scale).setResolution(2).setColor('#bbd7e9');
    this.skinControls.setPosition(x,y+241*scale).setScale(scale);
  }

  private repositionUI() {
    this.leaderboardContainer.setPosition(this.cx, this.cy);
    this.aboutContainer.setPosition(this.cx, this.cy);
    this.updateAboutMask();
    if (this.art.view) {
      this.repositionOrbitalMenu();
      return;
    }
    const btnH = 44;
    const btnGap = 12;
    const firstBtnY = this.cy - 20;

    this.titleText.setPosition(this.cx, this.cy - 140);
    this.titleText.setScale(Math.min(1, (this.scale.width - 32) / this.titleText.width));
    this.subtitleText.setPosition(this.cx, this.cy - 82);

    this.menuButtons.forEach((btn, i) => {
      btn.setPosition(this.cx, firstBtnY + (btnH + btnGap) * i);
    });

    const footerY = firstBtnY + (btnH + btnGap) * 3 + btnH / 2 + 28;
    this.volText.setPosition(this.cx, footerY);
    this.nameText.setPosition(this.cx, footerY + 22);
    const scale = Math.min(1,(this.scale.width-24)/346);
    this.skinControls.setPosition(this.cx, footerY + 74).setScale(scale);
    if (this.scale.height < 650) {
      const compact = Math.min(1, this.scale.height / 520);
      const y = this.cy - 82*compact;
      this.titleText.setY(this.cy-196*compact).setScale(Math.min(compact, (this.scale.width-32)/this.titleText.width));
      this.subtitleText.setY(this.cy-141*compact).setScale(compact);
      this.menuButtons.forEach((btn,i) => btn.setY(y+i*56*compact).setScale(compact));
      this.volText.setY(this.cy+136*compact);
      this.nameText.setY(this.cy+157*compact);
      this.skinControls.setY(this.cy+211*compact).setScale(Math.min(scale,compact));
    } else {
      this.subtitleText.setScale(1);
      this.menuButtons.forEach(btn => btn.setScale(1));
    }
    this.planetSprite.setVisible(this.scale.height>=650);
  }

  private updateAboutMask() {
    const panelW = this.aboutPanelW;
    const panelH = this.aboutPanelH;
    const m = this.isMobile;
    const pad = m ? 16 : 36;
    const contentX = -panelW / 2 + pad;
    const contentTop = -panelH / 2 + (m ? 52 : 65);
    const contentW = panelW - pad * 2;
    const contentH = panelH - (m ? 80 : 110);

    this.aboutBackdrop.setPosition(this.cx, this.cy);
    if (this.showingAbout) {
      this.drawAboutScrollbar(panelW, panelH, contentTop, contentH);
    }

    this.aboutMaskGfx.clear();
    this.aboutMaskGfx.fillStyle(0xffffff);
    this.aboutMaskGfx.fillRect(this.cx + contentX, this.cy + contentTop, contentW, contentH);
  }

  update(time: number, delta: number) {
    this.art.clock = time;
    if (this.art.view) return;
    this.planetSprite.setPosition(this.cx, this.cy - 250);
    this.updateStars(delta);
    this.drawBackground(time);
  }

  private generateStars() {
    this.starField = [];
    this.starFieldW = Math.max(this.scale.width, 1200);
    this.starFieldH = Math.max(this.scale.height, 900);

    // Pick a random travel direction: 8 cardinals/diagonals, equal chance.
    const dirIdx = Math.floor(Math.random() * 8);
    const angle = (dirIdx * Math.PI) / 4;
    this.starDirX = Math.cos(angle);
    this.starDirY = Math.sin(angle);

    const count = 320;
    for (let i = 0; i < count; i++) {
      // Three parallax layers: far (slow, dim, small), mid, near (fast, bright, larger).
      const layer = Math.random();
      let s: number, a: number, speed: number;
      if (layer < 0.55) {
        s = Math.random() * 0.8 + 0.3;
        a = Math.random() * 0.35 + 0.15;
        speed = 4;
      } else if (layer < 0.88) {
        s = Math.random() * 1.2 + 0.7;
        a = Math.random() * 0.4 + 0.35;
        speed = 9;
      } else {
        s = Math.random() * 1.6 + 1.2;
        a = Math.random() * 0.35 + 0.6;
        speed = 16;
      }
      this.starField.push({
        x: Math.random() * this.starFieldW,
        y: Math.random() * this.starFieldH,
        s, a, speed,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
  }

  private updateStars(delta: number) {
    const w = this.scale.width;
    const h = this.scale.height;
    if (w > this.starFieldW) this.starFieldW = w;
    if (h > this.starFieldH) this.starFieldH = h;

    const dt = delta / 1000;
    const dx = this.starDirX;
    const dy = this.starDirY;
    const margin = 4;

    for (const s of this.starField) {
      s.x += s.speed * dx * dt;
      s.y += s.speed * dy * dt;

      if (s.x > w + margin) { s.x = -margin; s.y = Math.random() * h; }
      else if (s.x < -margin) { s.x = w + margin; s.y = Math.random() * h; }

      if (s.y > h + margin) { s.y = -margin; s.x = Math.random() * w; }
      else if (s.y < -margin) { s.y = h + margin; s.x = Math.random() * w; }
    }
  }

  private drawBackground(time: number) {
    const g = this.planetGfx;
    g.clear();

    for (const s of this.starField) {
      const tw = 0.75 + 0.25 * Math.sin(time * 0.002 + s.twinkle);
      g.fillStyle(0xffffff, Math.min(1, s.a * tw));
      g.fillCircle(s.x, s.y, s.s);
    }

  }

  private createBoxButton(x: number, y: number, w: number, h: number, label: string, accent: number, cb: () => void): Phaser.GameObjects.Container {
    if (this.art.view) return orbitalButton(this, label.slice(3), this.menuButtons.length, cb);
    const container = this.add.container(x, y).setDepth(10);
    const gfx = this.add.graphics();

    const draw = (hover: boolean) => {
      gfx.clear();
      gfx.fillStyle(0x0b1224, hover ? 0.95 : 0.8);
      gfx.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      gfx.lineStyle(1.5, accent, hover ? 1 : 0.55);
      gfx.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
    };
    draw(false);

    const text = this.add.text(0, 0, label, {
      fontSize: '17px',
      fontFamily: '"Segoe UI", system-ui, sans-serif',
      color: '#dbeaff',
      fontStyle: 'bold',
    } as any).setOrigin(0.5);
    text.setLetterSpacing?.(2);

    const hit = this.add.rectangle(0, 0, w, h, 0x000000, 0).setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => { draw(true); text.setColor('#ffffff'); });
    hit.on('pointerout', () => { draw(false); text.setColor('#dbeaff'); });
    hit.on('pointerdown', cb);

    container.add([gfx, text, hit]);
    return container;
  }

  private promptNameChange() {
    const openModal = (window as any).shieldrOpenNameModal;
    if (!openModal) return;
    const oldName = StorageManager.getGuardianName();
    openModal(oldName, (newName: string) => {
      StorageManager.renameGuardian(newName);
      this.nameText.setText(`✎  ${newName}`);
      if (this.showingLB) {
        this.leaderboardContainer.destroy();
        if (this.leaderboardBackdrop) this.leaderboardBackdrop.destroy();
        this.buildLeaderboard();
        this.leaderboardBackdrop.setVisible(true);
        this.leaderboardContainer.setVisible(true);
      }
    });
  }

  /* ===== LEADERBOARD ===== */

  private buildLeaderboard() {
    const m = this.isMobile;
    const sw = this.scale.width;
    const sh = this.scale.height;
    const panelW = m ? Math.min(sw - 24, 360) : 500;
    const panelH = m ? Math.min(sh - 40, 360) : 400;

    this.leaderboardBackdrop = this.add.rectangle(this.cx, this.cy, this.scale.width * 2, this.scale.height * 2, 0x000000, 0.5)
      .setDepth(49).setVisible(false).setInteractive();
    if (!m) this.leaderboardBackdrop.on('pointerdown', () => this.toggleLeaderboard());

    this.leaderboardContainer = this.add.container(this.cx, this.cy).setDepth(50).setVisible(false);

    const bg = this.add.rectangle(0, 0, panelW, panelH, 0x0a0a1a, 0.95)
      .setStrokeStyle(2, 0x335577)
      .setInteractive();
    this.leaderboardContainer.add(bg);

    const title = this.add.text(0, -panelH / 2 + 20, 'MY LEADERBOARD', {
      fontSize: m ? '18px' : '22px', fontFamily: '"Segoe UI", system-ui, sans-serif',
      color: '#4af', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.leaderboardContainer.add(title);

    const entries = StorageManager.getLeaderboard().slice(0, 10);
    const colX = -panelW / 2 + 18;

    if (entries.length === 0) {
      const empty = this.add.text(0, 0, 'No scores stored yet.\nPlay a Competitive run to start your record.', {
        fontSize: m ? '13px' : '15px', fontFamily: '"Segoe UI", system-ui, sans-serif',
        color: '#8899aa', align: 'center', lineSpacing: 6,
      }).setOrigin(0.5);
      this.leaderboardContainer.add(empty);
    } else {
      if (!m) {
        const header = this.add.text(colX, -panelH / 2 + 50, 'RANK   NAME             RANK        WAVE   SCORE', {
          fontSize: '11px', fontFamily: 'monospace', color: '#556677',
        });
        this.leaderboardContainer.add(header);
      }

      const rowStart = m ? -panelH / 2 + 50 : -panelH / 2 + 70;
      const rowGap = m ? 22 : 26;

      entries.forEach((e, i) => {
        const rank = String(i + 1).padStart(2, ' ');
        let rowStr: string;
        if (m) {
          const name = e.name.substring(0, 12).padEnd(12, ' ');
          const wave = String(e.wave).padStart(3, ' ');
          const score = String(e.score).padStart(6, ' ');
          rowStr = `${rank}  ${name} W${wave} ${score}`;
        } else {
          const name = e.name.padEnd(16, ' ');
          const titleStr = (e.title || '').padEnd(10, ' ');
          const wave = String(e.wave).padStart(4, ' ');
          const score = String(e.score).padStart(7, ' ');
          rowStr = `${rank}     ${name} ${titleStr} ${wave}   ${score}`;
        }
        const row = this.add.text(colX, rowStart + i * rowGap, rowStr, {
          fontSize: m ? '11px' : '13px', fontFamily: 'monospace',
          color: i === 0 ? '#ffcc44' : i < 3 ? '#44aaff' : '#8899aa',
        });
        this.leaderboardContainer.add(row);
      });
    }

    const comingSoon = this.add.text(0, panelH / 2 - 48, '🌐  Global leaderboard coming soon', {
      fontSize: m ? '11px' : '12px', fontFamily: '"Segoe UI", system-ui, sans-serif',
      color: '#556677', fontStyle: 'italic',
    }).setOrigin(0.5);
    this.leaderboardContainer.add(comingSoon);

    const closeBtn = this.add.text(0, panelH / 2 - 20, '[ CLOSE ]', {
      fontSize: m ? '13px' : '14px', fontFamily: '"Segoe UI", system-ui, sans-serif', color: '#556677',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ffffff'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#556677'));
    closeBtn.on('pointerdown', () => this.toggleLeaderboard());
    this.leaderboardContainer.add(closeBtn);
  }

  private toggleLeaderboard() {
    this.showingLB = !this.showingLB;
    if (this.showingLB) {
      this.leaderboardContainer.destroy();
      if (this.leaderboardBackdrop) this.leaderboardBackdrop.destroy();
      this.buildLeaderboard();
      this.leaderboardBackdrop.setVisible(true);
      this.leaderboardContainer.setVisible(true);
    } else {
      this.leaderboardContainer.setVisible(false);
      this.leaderboardBackdrop.setVisible(false);
    }
  }

  /* ===== ABOUT / HOW TO PLAY ===== */

  private buildAbout() {
    const m = this.isMobile;
    const sw = this.scale.width;
    const sh = this.scale.height;
    const panelW = m ? Math.min(sw - 16, 500) : 820;
    const panelH = m ? Math.min(sh - 16, 700) : 780;
    this.aboutPanelW = panelW;
    this.aboutPanelH = panelH;

    this.aboutBackdrop = this.add.rectangle(this.cx, this.cy, this.scale.width * 2, this.scale.height * 2, 0x000000, 0.5)
      .setDepth(59).setVisible(false).setInteractive();
    if (!m) this.aboutBackdrop.on('pointerdown', () => this.toggleAbout());

    this.aboutContainer = this.add.container(this.cx, this.cy).setDepth(60).setVisible(false);

    const bg = this.add.rectangle(0, 0, panelW, panelH, 0x0a0a1a, 0.97)
      .setStrokeStyle(2, 0x335577)
      .setInteractive();
    this.aboutContainer.add(bg);

    const panelTitle = this.add.text(0, -panelH / 2 + 28, 'HOW TO PLAY', {
      fontSize: m ? '20px' : '28px', fontFamily: '"Segoe UI", system-ui, sans-serif',
      color: '#44aaff', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.aboutContainer.add(panelTitle);

    const xBtn = this.add.text(panelW / 2 - (m ? 20 : 32), -panelH / 2 + 24, '✕', {
      fontSize: m ? '20px' : '22px', fontFamily: '"Segoe UI", system-ui, sans-serif', color: '#556677',
      padding: m ? { x: 8, y: 4 } : undefined,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    xBtn.on('pointerover', () => xBtn.setColor('#ff6666'));
    xBtn.on('pointerout', () => xBtn.setColor('#556677'));
    xBtn.on('pointerdown', () => this.toggleAbout());
    this.aboutContainer.add(xBtn);

    const pad = m ? 16 : 36;
    const contentX = -panelW / 2 + pad;
    const contentTop = -panelH / 2 + (m ? 52 : 65);
    const contentW = panelW - pad * 2;
    const contentH = panelH - (m ? 80 : 110);
    this.aboutContentH = contentH;

    this.aboutMaskGfx = this.make.graphics({});
    this.aboutMaskGfx.fillStyle(0xffffff);
    this.aboutMaskGfx.fillRect(this.cx + contentX, this.cy + contentTop, contentW, contentH);
    this.aboutMask = this.aboutMaskGfx.createGeometryMask();

    this.aboutContent = this.add.container(0, 0);
    this.aboutContent.setMask(this.aboutMask);
    this.aboutContainer.add(this.aboutContent);

    const h = this.addAboutText(contentX, contentTop, contentW);
    this.aboutTotalH = h;

    this.aboutScrollbar = this.add.graphics().setDepth(61).setVisible(false);
    this.drawAboutScrollbar(panelW, panelH, contentTop, contentH);

    const closeBtn = this.add.text(0, panelH / 2 - 20, '[ CLOSE ]', {
      fontSize: m ? '14px' : '18px', fontFamily: '"Segoe UI", system-ui, sans-serif', color: '#556677',
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ffffff'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#556677'));
    closeBtn.on('pointerdown', () => this.toggleAbout());
    this.aboutContainer.add(closeBtn);
  }

  private drawAboutScrollbar(panelW: number, panelH: number, contentTop: number, contentH: number) {
    const g = this.aboutScrollbar;
    g.clear();
    if (this.aboutTotalH <= contentH) return;

    const trackX = this.cx + panelW / 2 - 20;
    const trackY = this.cy + contentTop;
    const trackH = contentH;
    const trackW = 6;

    g.fillStyle(0x223344, 0.5);
    g.fillRoundedRect(trackX, trackY, trackW, trackH, 3);

    const ratio = contentH / this.aboutTotalH;
    const thumbH = Math.max(30, trackH * ratio);
    const maxScroll = this.aboutTotalH - contentH;
    const scrollFrac = maxScroll > 0 ? this.aboutScrollY / maxScroll : 0;
    const thumbY = trackY + scrollFrac * (trackH - thumbH);

    g.fillStyle(0x44aaff, 0.6);
    g.fillRoundedRect(trackX, thumbY, trackW, thumbH, 3);
  }

  private addAboutText(x: number, startY: number, maxW: number): number {
    const m = this.isMobile;

    const hdr = (txt: string, y: number, color = '#44aaff') => {
      const t = this.add.text(x, y, txt, {
        fontSize: m ? '15px' : '20px', fontFamily: '"Segoe UI", system-ui, sans-serif',
        color, fontStyle: 'bold',
      }).setWordWrapWidth(maxW);
      this.aboutContent.add(t);
      return t.height + (m ? 5 : 8);
    };

    const body = (txt: string, y: number, color = '#8899aa') => {
      const t = this.add.text(x, y, txt, {
        fontSize: m ? '12px' : '16px', fontFamily: '"Segoe UI", system-ui, sans-serif',
        color, lineSpacing: m ? 3 : 6,
      }).setWordWrapWidth(maxW);
      this.aboutContent.add(t);
      return t.height + (m ? 6 : 10);
    };

    const item = (name: string, color: string, desc: string, y: number) => {
      const nameText = this.add.text(x, y, `● ${name}`, {
        fontSize: m ? '13px' : '16px', fontFamily: '"Segoe UI", system-ui, sans-serif',
        color, fontStyle: 'bold',
      });
      this.aboutContent.add(nameText);
      const indent = m ? 10 : 14;
      const descText = this.add.text(x + indent, y + (m ? 18 : 22), desc, {
        fontSize: m ? '11px' : '14px', fontFamily: '"Segoe UI", system-ui, sans-serif',
        color: '#778899', lineSpacing: m ? 2 : 4,
      }).setWordWrapWidth(maxW - indent);
      this.aboutContent.add(descText);
      return (m ? 18 : 22) + descText.height + (m ? 5 : 8);
    };

    let y = startY;

    // THE GAME
    y += hdr('THE GAME', y);
    y += body(
      'Defend your planet from endless waves of enemies. ' +
      'Left-click to place force field walls that destroy anything they touch. ' +
      'Survive as long as you can — there is no final wave.',
      y,
    );

    y += 6;
    y += hdr('CONTROLS', y);
    y += body(
      'Left-click — Place a force field (perpendicular to planet)\n' +
      'Right-click — Use item in Slot 1 of the item queue\n' +
      'Space — Emergency clear all active force fields\n' +
      'ESC — Pause the game',
      y,
    );

    y += 6;
    y += hdr('ENEMIES', y, '#ff8866');

    y += item('Drone', '#44ff88',
      'Fast triangle. 3 damage. Appears from Wave 1.', y);
    y += item('Rocket', '#ff6644',
      'Slow, heavy wedge. 15 damage. Appears from Wave 4.', y);
    y += item('Shooter', '#aa44ff',
      'Diamond shape. Stops at range and fires energy bolts (5 dmg each). 8 damage on contact. Appears from Wave 7.', y);
    y += item('Splitter', '#44ff44',
      'Large hexagon. 10 damage. When destroyed far from the planet, splits into 2–3 fast mini-drones (2 dmg each). Kill it close to the planet for a clean kill. Appears from Wave 9.', y);
    y += item('Phaser', '#44ffff',
      'Octagon that flickers visible/invisible every 0.8s. Can only be hit while visible — passes through shields when invisible. 10 damage. Appears from Wave 12.', y);
    y += item('Shield Breaker', '#ff4444',
      'Large armored wedge. First shield hit destroys the shield instead of the breaker. Requires a second shield to destroy it. 20 damage. Appears from Wave 14.', y);

    y += 6;
    y += hdr('MINI-BOSSES', y, '#ff8833');
    y += body('Every 10 waves, a mini-boss spawns alongside normal enemies.', y);

    y += item('Carrier', '#ff8833',
      'Huge orange diamond. Very slow. Spawns drones every 3s (max 8). Takes 3 shield hits to destroy. Each hit staggers it for 2s. 25 damage. +500 score. Appears at Wave 10, 20, 30...', y);
    y += item('Siege Unit', '#44ddcc',
      'Teal crescent that orbits the planet instead of charging it. Fires 3-bolt volleys every 2.5s. Orbit shrinks each lap. 1 shield hit kill. 30 damage if it reaches the planet. +400 score. Appears at Wave 20, 30...', y);

    y += 6;
    y += hdr('SHIELD MECHANICS', y, '#88ddff');
    y += body(
      'Force fields are free to place with no cooldown. They last 5 seconds base duration and destroy enemies on contact.',
      y,
    );

    y += item('Overcharge', '#ffaa44',
      'If a single shield destroys 5+ enemies, it detonates on expiry with a blast radius that destroys nearby enemies.', y);
    y += item('Shield Interference', '#ff6666',
      'Overlapping shields decay faster (1.5x per overlap). Spread them out for full coverage.', y);

    y += 6;
    y += hdr('SCORING', y, '#ffcc44');
    y += body(
      'Drone +50  ·  Shooter +75  ·  Splitter +75  ·  Phaser +100\n' +
      'Rocket +100  ·  Shield Breaker +200  ·  Mini-Drone +25\n' +
      'Carrier +500  ·  Siege Unit +400',
      y,
    );
    y += body(
      'Multi-Kill: A shield that kills 3–4 enemies = x1.5 score. 5–7 = x2. 8+ = x3.\n' +
      'Close Call: +150 for killing an enemy very close to the planet.\n' +
      'Last Second: +100 for blocking a projectile near the planet.\n' +
      'Perfect Shield: +200 for clearing a wave with zero planet damage.',
      y,
    );

    y += 6;
    y += hdr('PERFECT SHIELD STREAK', y, '#ff8844');
    y += body(
      'Consecutive zero-damage waves build a streak (shown as 🔥 on HUD). ' +
      'Each streak wave adds +0.5s to all shield durations. ' +
      'Any planet damage resets the streak to zero.',
      y,
    );

    y += 6;
    y += hdr('PASSIVE UPGRADES', y, '#44ff44');
    y += body('Colored orbs float across the screen between or during waves. Click to collect.', y);

    y += item('Duration+', '#44ff44',
      'Green orb. Shields last 3s longer. Stacks 3 times (max +9s).', y);
    y += item('Width+', '#4488ff',
      'Blue orb. Shields become 25% wider. Stacks 3 times.', y);
    y += body(
      'Shields always reflect enemy projectiles back at the nearest enemy.',
      y,
    );
    y += body(
      'Every 3rd orb spawn shows 2 orbs side by side — pick one, the other fades.',
      y,
    );

    y += 6;
    y += hdr('ITEM ROULETTE SYSTEM', y, '#ffffff');
    y += body(
      'You have a 2-slot item queue (shown at top-center of the HUD). ' +
      'Slot 1 is ready — right-click to use. Slot 2 auto-shifts to Slot 1 when used. ' +
      'If both slots are full when you earn an item, it\'s lost.',
      y,
    );
    y += body(
      'Earn items by: collecting Item Box orbs (rainbow ? orbs), ' +
      'destroying 5+ enemies with one shield, or clearing a perfect wave.',
      y,
    );

    y += 4;
    y += hdr('ITEMS', y, '#aabbcc');

    y += item('Gravity Field', '#44ffff',
      'Right-click to place. Pushes nearby enemies away from the planet for 3s. Buys time by shoving enemies back toward the screen edge.', y);
    y += item('Time Bender', '#ffffff',
      'All enemies slow to 30% speed for 4s. Shields work normally.', y);
    y += item('Health Surge', '#ff4444',
      'Instantly restores 20 HP to the planet (max 100).', y);
    y += item('Star Bomb', '#ffdd44',
      'Your next shield placement triggers a massive explosion (3x shield radius). The shield still exists after the blast.', y);
    y += item('Time Freeze', '#aa44ff',
      'All enemies and projectiles freeze in place for 2.5s. You can still place shields to destroy them.', y);
    y += item('Star Shield', '#ffcc44',
      'The planet becomes invulnerable for 8s. Enemies that reach the planet are destroyed but deal no damage. Golden dome visual with countdown ring.', y);
    y += item('Fighter Jets', '#75daff',
      'Three jets launch 120° apart and fly their own paths back to Earth. Each carries two homing missiles that prioritize enemies closest to Earth. Each missile deals one hit.', y);
    y += item('Cardinal Rift', '#ff44ff',
      'All enemies warp to the nearest cardinal direction (N/S/E/W). Consolidates scattered enemies into 4 predictable lanes.', y);

    y += 6;
    y += hdr('RANKS', y, '#ffcc44');
    y += body(
      'Your highest wave reached earns a rank title:\n' +
      'Wave 5: Watcher  ·  Wave 10: Defender  ·  Wave 15: Guardian\n' +
      'Wave 20: Sentinel  ·  Wave 25: Warden  ·  Wave 30: Archon\n' +
      'Wave 40: Overlord  ·  Wave 50+: Eternal',
      y,
    );

    y += 6;
    y += hdr('GAME MODES', y);
    y += body(
      'Competitive — Full game with scoring. Your score is saved to the leaderboard.\n' +
      'Practice — No planet damage, no score recording. Experiment freely.',
      y,
    );

    y += 10;
    return y - startY;
  }

  private scrollAbout(dy: number) {
    const maxScroll = Math.max(0, this.aboutTotalH - this.aboutContentH);
    this.aboutScrollY = Phaser.Math.Clamp(this.aboutScrollY + dy, 0, maxScroll);
    this.aboutContent.setY(-this.aboutScrollY);
    const contentTop = -this.aboutPanelH / 2 + (this.isMobile ? 52 : 65);
    this.drawAboutScrollbar(this.aboutPanelW, this.aboutPanelH, contentTop, this.aboutContentH);
  }

  private toggleAbout() {
    this.showingAbout = !this.showingAbout;
    if (this.showingAbout) {
      this.aboutScrollY = 0;
      this.aboutContent.setY(0);
      this.aboutBackdrop.setVisible(true);
      this.aboutContainer.setVisible(true);
      this.aboutContainer.setPosition(this.cx, this.cy);
      this.aboutScrollbar.setVisible(true);
      const panelW = this.aboutPanelW, panelH = this.aboutPanelH;
      const contentTop = -panelH / 2 + (this.isMobile ? 52 : 65);
      this.drawAboutScrollbar(panelW, panelH, contentTop, this.aboutContentH);
    } else {
      this.aboutBackdrop.setVisible(false);
      this.aboutContainer.setVisible(false);
      this.aboutScrollbar.setVisible(false);
    }
  }
}
