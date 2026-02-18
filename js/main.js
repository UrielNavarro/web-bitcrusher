// Audio pipeline variables
let audioCtx = null;
let audioBuffer = null;
let sourceNode = null;
let bitcrusherNode = null;
let analyserNode = null;

// UI Elements
const playBtn = document.getElementById("playBtn");
const stopBtn = document.getElementById("stopBtn");
const input = document.getElementById("audioFile");
const bitsControl = document.getElementById("bitsControl");
const samplesControl = document.getElementById("samplesControl");
const statusText = document.getElementById("statusText");

// Visualizer Elements
const bitsValueDisplay = document.getElementById("bitsValue");
const samplesValueDisplay = document.getElementById("samplesValue");
const canvas = document.getElementById("oscilloscope");
const canvasCtx = canvas.getContext("2d");

// Animation frame ID to stop the drawing loop when not playing
let drawVisual = null;


// 1. SYSTEM BOOT: Initialize Audio Engine
document.addEventListener('click', async () => {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        
        try {
            // Load the DSP module
            await audioCtx.audioWorklet.addModule('js/effects-processor.js');
            statusText.innerText = "STATUS: ONLINE (AWAITING AUDIO)";
            statusText.style.color = "var(--primary-color)";
            
            // Setup canvas dimensions to match display size
            canvas.width = canvas.clientWidth;
            canvas.height = canvas.clientHeight;
        } catch (err) {
            statusText.innerText = "STATUS: ERROR LOADING DSP";
            statusText.style.color = "red";
            console.error("Worklet error: ", err);
        }
    }
    
    if (audioCtx.state === "suspended") {
        await audioCtx.resume();
    }
}, { once: true });


// 2. AUDIO TRANSPORT: Play
function playAudio() {
    if (!audioBuffer) return;
    if (sourceNode) stopAudio(); // Ensure clean slate

    // Create Nodes
    sourceNode = audioCtx.createBufferSource();
    bitcrusherNode = new AudioWorkletNode(audioCtx, 'effects-processor');
    analyserNode = audioCtx.createAnalyser();

    // Node Configurations
    sourceNode.buffer = audioBuffer;
    sourceNode.loop = true;
    analyserNode.fftSize = 2048; // Resolution of the canvas line

    // Sync initial parameter values
    bitcrusherNode.parameters.get('bits').value = parseInt(bitsControl.value);
    bitcrusherNode.parameters.get('downsample').value = parseInt(samplesControl.value);

    // AUDIO ROUTING: Source -> Effect -> Analyser -> Speakers
    sourceNode.connect(bitcrusherNode);
    bitcrusherNode.connect(analyserNode);
    analyserNode.connect(audioCtx.destination);

    sourceNode.start();
    
    // UI Update
    playBtn.disabled = true;
    stopBtn.disabled = false;
    statusText.innerText = "STATUS: SIGNAL PROCESSING...";

    // Start drawing the waveform
    drawWaveform();
}


// 3. AUDIO TRANSPORT: Stop
function stopAudio() {
    if (sourceNode) {
        sourceNode.stop();
        sourceNode.disconnect();
    }
    if (bitcrusherNode) bitcrusherNode.disconnect();
    if (analyserNode) analyserNode.disconnect();

    sourceNode = null;
    bitcrusherNode = null;
    
    // UI Update
    playBtn.disabled = false;
    stopBtn.disabled = true;
    statusText.innerText = "STATUS: IDLE";

    // Stop drawing loop and clear canvas
    cancelAnimationFrame(drawVisual);
    canvasCtx.clearRect(0, 0, canvas.width, canvas.height);
}


// 4. VISUALIZER: Draw the oscilloscope
function drawWaveform() {
    // Request the next animation frame to create a loop
    drawVisual = requestAnimationFrame(drawWaveform);

    const bufferLength = analyserNode.frequencyBinCount; // 1024 data points
    const dataArray = new Uint8Array(bufferLength);
    
    // Get the current time-domain audio data
    analyserNode.getByteTimeDomainData(dataArray);

    // Matrix styling for the canvas
    canvasCtx.fillStyle = 'rgba(0, 0, 0, 0.2)'; // Fades old frames to create a trail
    canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

    canvasCtx.lineWidth = 2;
    canvasCtx.strokeStyle = '#00ff41'; // Matrix green
    canvasCtx.beginPath();

    const sliceWidth = canvas.width * 1.0 / bufferLength;
    let x = 0;

    // Plot the audio data points
    for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0; // Normalize between 0 and 2
        const y = v * canvas.height / 2;

        if (i === 0) canvasCtx.moveTo(x, y);
        else canvasCtx.lineTo(x, y);

        x += sliceWidth;
    }

    canvasCtx.lineTo(canvas.width, canvas.height / 2);
    canvasCtx.stroke();
}


// 5. EVENT LISTENERS: Real-time UI controls
bitsControl.addEventListener('input', function() {
    bitsValueDisplay.innerText = this.value;
    if (bitcrusherNode) {
        bitcrusherNode.parameters.get('bits').setValueAtTime(this.value, audioCtx.currentTime);
    }
});

samplesControl.addEventListener('input', function() {
    samplesValueDisplay.innerText = this.value;
    if (bitcrusherNode) {
        bitcrusherNode.parameters.get('downsample').setValueAtTime(this.value, audioCtx.currentTime);
    }
});


// 6. EVENT LISTENERS: File Upload
input.addEventListener("change", async e => {
    if (!audioCtx) {
        alert("System offline. Please click anywhere on the interface to boot before loading files.");
        e.target.value = ""; // Reset input
        return;
    }

    const file = e.target.files[0];
    if (!file) return;

    statusText.innerText = "STATUS: DECODING AUDIO...";
    
    const arrayBuffer = await file.arrayBuffer();
    audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    
    statusText.innerText = "STATUS: AUDIO LOADED. READY TO PROCESS.";
    playBtn.disabled = false;
});

playBtn.addEventListener("click", playAudio);
stopBtn.addEventListener("click", stopAudio);