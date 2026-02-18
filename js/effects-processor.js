class EffectsProcessor extends AudioWorkletProcessor {
    constructor() {
        super();
        
        // Internal clock for the Sample & Hold effect
        this.phase = 0; 
        
        // Memory banks to freeze the signal state
        this.lastSampleLeft = 0;
        this.lastSampleRight = 0;
    }

    // Define parameters accessible from the UI
    static get parameterDescriptors() {
        return [
            { name: 'bits', defaultValue: 16, minValue: 1, maxValue: 16 },
            { name: 'downsample', defaultValue: 1, minValue: 1, maxValue: 50 }
        ];
    }

    process(inputs, outputs, parameters) {
        // Retrieve primary input/output routing connections
        const input = inputs[0]; 
        const output = outputs[0];

        // Bypass processing if no signal is detected
        if (!input || input.length === 0) return true;

        // Extract left channel data arrays
        const leftInput = input[0];
        const leftOutput = output[0];
        
        // Determine audio format and prepare right channel if stereo
        const isStereo = input.length > 1; 
        let rightInput, rightOutput;
        if (isStereo) {
            rightInput = input[1];
            rightOutput = output[1];
        }

        // Fetch current parameter values
        const bits = parameters.bits.length > 1 ? parameters.bits[0] : parameters.bits;
        const downsample = parameters.downsample.length > 1 ? parameters.downsample[0] : parameters.downsample;
        
        // Calculate quantization steps for Bitcrushing
        const step = Math.pow(2, bits);

        // CORE DSP LOOP
        // Process blocks of 128 samples per render quantum
        if (isStereo) {
            // Stereo Loop
            for (let i = 0; i < leftInput.length; i++) {
                
                // Downsample trigger: Update signal snapshot based on factor
                if (this.phase % Math.floor(downsample) === 0) {
                    this.lastSampleLeft = Math.round(leftInput[i] * step) / step;
                    this.lastSampleRight = Math.round(rightInput[i] * step) / step;
                }
                
                // Output current state (frozen or fresh)
                leftOutput[i] = this.lastSampleLeft;
                rightOutput[i] = this.lastSampleRight;
                
                this.phase++;
            }
        } else {
            // Mono Loop
            for (let i = 0; i < leftInput.length; i++) {
                
                if (this.phase % Math.floor(downsample) === 0) {
                    this.lastSampleLeft = Math.round(leftInput[i] * step) / step;
                }
                
                leftOutput[i] = this.lastSampleLeft;
                this.phase++;
            }
        }
        
        // Keep processor alive
        return true; 
    }
}

registerProcessor('effects-processor', EffectsProcessor);