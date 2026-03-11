let capture;
let handsfree;
let faceapi;
let detections = [];

let balls = []; 
let staticCircles = []; 
let particles = []; 

const palettes = [
  ["#B5C1B4", "#8A9A86", "#687563", "#4A5344", "#D1DCD0"], 
  ["#D9BFC0", "#BD9598", "#9E6C71", "#7A4D52", "#EAD5D6"], 
  ["#C2CFD9", "#94A8B8", "#687F91", "#445563", "#DFE7ED"], 
  ["#D8C9BD", "#BFA492", "#9C7A63", "#735745", "#EBE2DB"], 
  ["#C8C6D4", "#9E9BB0", "#7A768F", "#545166", "#DBDCE3"], 
  ["#DCD1C1", "#C2B29A", "#A18F73", "#786850", "#EAE3D8"]  
];
let currentPaletteIndex = 0; 

// 状态追踪（防止重复触发）
let wasPinching = [false, false]; // 捏合状态
let wasMouthOpen = false; // 张嘴状态

let modelsLoaded = false; // 模型加载完成

function setup() {
  createCanvas(640, 480);
  capture = createCapture(VIDEO);
  capture.size(width, height);
  capture.hide();

  // 初始化手部
  handsfree = new Handsfree({
    showDebug: false,
    hands: true,
    maxNumHands: 2
  });
  handsfree.start();

  // 初始化人脸
  const faceOptions = {
    withLandmarks: true,
    withDescriptors: false,
  };
  faceapi = ml5.faceApi(capture, faceOptions, modelReady);

  noStroke();
}

function modelReady() {
  console.log("FaceAPI Loaded!");
  modelsLoaded = true;
  faceapi.detect(gotFaceResults);
}

function gotFaceResults(err, result) {
  if (err) { console.error(err); return; }
  detections = result;
  faceapi.detect(gotFaceResults); // 循环检测
}

function draw() {
  // 镜像显示摄像头画面
  push();
  translate(width, 0);
  scale(-1, 1);
  image(capture, 0, 0, width, height);
  pop();

  if (modelsLoaded) {
    checkMouthOpen(); // 张嘴切换颜色
    checkPinch(); // 捏合生成效果
  } else {
    fill(255);
    textSize(20);
    textAlign(CENTER, CENTER);
    text("Loading AI Models...", width / 2, height / 2);
  }

  // 更新小球
  for (let i = balls.length - 1; i >= 0; i--) {
    balls[i].move();
    balls[i].display();
    if (balls[i].isFinished) {
      balls.splice(i, 1);
    }
  }

  // 更新停留圆圈
  for (let i = staticCircles.length - 1; i >= 0; i--) {
    staticCircles[i].display();
    staticCircles[i].fadeOut();
    if (staticCircles[i].isFinished) {
      staticCircles.splice(i, 1);
    }
  }

  // 更新掉落粒子
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].move();
    particles[i].display();
    if (particles[i].isFinished) {
      particles.splice(i, 1);
    }
  }

  // 显示色系提示
  fill(255);
  textSize(16);
  textAlign(LEFT, TOP);
  text("Palette: " + (currentPaletteIndex + 1) + " / 6 (Open mouth to switch)", 20, 20);
}

// 检测捏合手势
function checkPinch() {
  const hands = handsfree.data?.hands;
  if (!hands?.multiHandLandmarks) return;

  hands.multiHandLandmarks.forEach((hand, index) => {
    // 获取大拇指和食指位置
    let thumbTip = hand[4];
    let indexTip = hand[8];

    // 计算两点距离
    let d = dist(thumbTip.x, thumbTip.y, indexTip.x, indexTip.y);
    let isPinching = d < 0.05; // 捏合判定

    // 新触发捏合时生成效果
    if (isPinching && !wasPinching[index]) {
      //视频左右反转）
      let px = (1 - indexTip.x) * width;
      let py = indexTip.y * height;
      
      let randomColor = random(palettes[currentPaletteIndex]);
      
      staticCircles.push(new StaticCircle(px, py, randomColor));
      balls.push(new Ball(px, py, randomColor));
      
      // 生成粒子
      for (let j = 0; j < 8; j++) {
        particles.push(new Particle(px, py, randomColor));
      }
    }
    wasPinching[index] = isPinching;
  });
}

// 检测张嘴
function checkMouthOpen() {
  if (detections && detections.length > 0) {
    let mouth = detections[0].parts.mouth;
    
    if (!mouth || mouth.length < 4) return;

    // 计算嘴巴纵横比 (MAR)
    let v1 = dist(mouth[1]._x, mouth[1]._y, mouth[11]._x, mouth[11]._y);
    let v2 = dist(mouth[2]._x, mouth[2]._y, mouth[10]._x, mouth[10]._y);
    let h = dist(mouth[0]._x, mouth[0]._y, mouth[6]._x, mouth[6]._y);
    
    let mar = (v1 + v2) / (2.0 * Math.max(h, 0.001));
    
    // 张嘴时MAR变大
    let isMouthOpen = (mar > 0.6);

    // 新触发张嘴时切换色系
    if (isMouthOpen && !wasMouthOpen) {
      currentPaletteIndex = (currentPaletteIndex + 1) % palettes.length;
    }
    wasMouthOpen = isMouthOpen;
  }
}

// 小球类
class Ball {
  constructor(x, y, c) {
    this.x = x;
    this.y = y;
    this.c = color(c);
    this.r = random(10, 25);
    this.life = 255;
    
    // 物理效果
    this.vx = random(-2, 2);
    this.vy = random(-5, -1); 
    this.gravity = 0.3;
    this.isFinished = false;
  }

  move() {
    this.vy += this.gravity; // 重力
    this.x += this.vx;
    this.y += this.vy;
    this.life -= 3; // 消失

    if (this.life <= 0) {
      this.isFinished = true;
    }
  }

  display() {
    push();
    this.c.setAlpha(this.life);
    fill(this.c);
    circle(this.x, this.y, this.r * 2);
    pop();
  }
}

// 停留圆圈类
class StaticCircle {
  constructor(x, y, c) {
    this.x = x;
    this.y = y;
    this.c = color(c);
    this.r = random(15, 35);
    this.life = 255;
    this.maxLife = 255;
  }

  fadeOut() {
    this.life -= 2; // 消失
    if (this.life <= 0) {
      this.isFinished = true;
    }
  }

  display() {
    push();
    this.c.setAlpha(this.life);
    noFill();
    stroke(this.c);
    strokeWeight(2);
    circle(this.x, this.y, this.r * 2);
    pop();
  }
}

// 粒子类
class Particle {
  constructor(x, y, c) {
    this.x = x;
    this.y = y;
    this.c = color(c);
    this.r = random(2, 5);
    this.life = 255;
    
    // 随机下落方向
    let angle = random(TWO_PI);
    let speed = random(1, 3);
    this.vx = cos(angle) * speed;
    this.vy = random(1, 4); // 向下
    this.gravity = 0.2;
  }

  move() {
    this.vy += this.gravity; // 重力
    this.x += this.vx;
    this.y += this.vy;
    this.life -= 4; // 消失

    if (this.life <= 0) {
      this.isFinished = true;
    }
  }

  display() {
    push();
    this.c.setAlpha(this.life);
    fill(this.c);
    noStroke();
    circle(this.x, this.y, this.r * 2);
    pop();
  }
}