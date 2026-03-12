# EdgeSight
EdgeSight is a digital clinometer application built with React Native and Expo. 
It allows users to estimate the height of distant objects (like trees, buildings, or poles) using their device's built-in accelerometer.

## How It Works
The app uses a simple 3-step biometric trigonometry process:
1. **Distance Input**: You measure and enter your horizontal distance from the target object.
2. **Base Angle**: You hold the phone vertically and align it with the base of the object to capture the elevation angle.
3. **Top Angle**: You tilt the phone up to align it with the top of the object to capture the second angle.

EdgeSight then instantly calculates the height using the formula:
`h = d × (tan(θ_top) − tan(θ_base))`


## Prerequisites
- Node.js
- npm or yarn
- React Native / Expo environment setup

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npx expo start
   ```

3. Run on a specific platform:
   - Press `i` to open iOS simulator
   - Press `a` to open Android emulator
   - Press `w` to open in browser
