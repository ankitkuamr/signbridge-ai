/**
 * ASL Fingerspelling Alphabet Classifier (A - Z)
 * Rule-based geometric classifier using MediaPipe Hand Landmarks (21 points).
 */

export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export class GestureClassifier {
  /**
   * Classify hand landmarks into an ASL letter (A - Z), or return null.
   */
  public classify(landmarks: Landmark[]): string | null {
    if (!landmarks || landmarks.length < 21) return null;

    // Landmark references
    const wrist = landmarks[0];
    const thumbCmc = landmarks[1];
    const thumbMcp = landmarks[2];
    const thumbIp = landmarks[3];
    const thumbTip = landmarks[4];

    const indexMcp = landmarks[5];
    const indexPip = landmarks[6];
    const indexDip = landmarks[7];
    const indexTip = landmarks[8];

    const middleMcp = landmarks[9];
    const middlePip = landmarks[10];
    const middleDip = landmarks[11];
    const middleTip = landmarks[12];

    const ringMcp = landmarks[13];
    const ringPip = landmarks[14];
    const ringDip = landmarks[15];
    const ringTip = landmarks[16];

    const pinkyMcp = landmarks[17];
    const pinkyPip = landmarks[18];
    const pinkyDip = landmarks[19];
    const pinkyTip = landmarks[20];

    // Palm size for scale normalization
    const palmSize = Math.max(0.01, this.dist(wrist, middleMcp));

    // Determine hand orientation: is upright or pointing down?
    const isHandPointingDown = wrist.y < middleMcp.y && middleTip.y > middleMcp.y;

    // Finger extension checks (relative to wrist and parent joints)
    const indexExt = this.isExtended(indexTip, indexPip, indexMcp, wrist, palmSize);
    const middleExt = this.isExtended(middleTip, middlePip, middleMcp, wrist, palmSize);
    const ringExt = this.isExtended(ringTip, ringPip, ringMcp, wrist, palmSize);
    const pinkyExt = this.isExtended(pinkyTip, pinkyPip, pinkyMcp, wrist, palmSize);

    // Finger folded checks
    const indexFolded = this.isFolded(indexTip, indexPip, indexMcp, wrist, palmSize);
    const middleFolded = this.isFolded(middleTip, middlePip, middleMcp, wrist, palmSize);
    const ringFolded = this.isFolded(ringTip, ringPip, ringMcp, wrist, palmSize);
    const pinkyFolded = this.isFolded(pinkyTip, pinkyPip, pinkyMcp, wrist, palmSize);

    // Thumb state checks
    const thumbExt =
      this.dist(thumbTip, indexMcp) > palmSize * 0.42 &&
      this.dist(thumbTip, wrist) > this.dist(thumbIp, wrist) * 1.1;
    const thumbUp = thumbTip.y < thumbIp.y;

    // Finger distances
    const dThumbIndex = this.dist(thumbTip, indexTip);
    const dThumbMiddle = this.dist(thumbTip, middleTip);
    const dThumbRing = this.dist(thumbTip, ringTip);
    const dThumbPinky = this.dist(thumbTip, pinkyTip);
    const dIndexMiddle = this.dist(indexTip, middleTip);

    // ==========================================
    // 1. HIGH-DISTINCTIVENESS GESTURES
    // ==========================================

    // 'Y' - Thumb and Pinky extended OUT/UP, other 3 folded (Shaka)
    if (thumbExt && pinkyExt && indexFolded && middleFolded && ringFolded) {
      return 'Y';
    }

    // 'L' - Thumb and Index extended at ~90 degrees, others folded
    if (
      thumbExt &&
      indexExt &&
      middleFolded &&
      ringFolded &&
      pinkyFolded &&
      dThumbIndex > palmSize * 0.42 &&
      !isHandPointingDown
    ) {
      return 'L';
    }

    // 'W' - Index, Middle, Ring extended UP, Pinky folded
    if (indexExt && middleExt && ringExt && pinkyFolded) {
      return 'W';
    }

    // 'V' - Index and Middle extended UP, spread apart
    if (indexExt && middleExt && ringFolded && pinkyFolded && !isHandPointingDown) {
      if (dIndexMiddle > palmSize * 0.16) {
        return 'V';
      }
      // 'R' - Index and Middle crossed
      const isCrossed =
        Math.abs(indexTip.x - middleTip.x) < palmSize * 0.09 ||
        (indexTip.x - middleTip.x) * (indexMcp.x - middleMcp.x) < 0;
      if (isCrossed) {
        return 'R';
      }
      // 'U' - Index and Middle extended UP touching together
      return 'U';
    }

    // 'F' - OK sign: Thumb and Index tips touch, Middle, Ring, Pinky extended UP
    if (dThumbIndex < palmSize * 0.22 && middleExt && ringExt && pinkyExt) {
      return 'F';
    }

    // 'B' - 4 fingers straight UP, thumb folded across palm
    if (indexExt && middleExt && ringExt && pinkyExt && !thumbExt && !isHandPointingDown) {
      return 'B';
    }

    // 'D' - Index straight UP, Thumb touching middle tip in circle, ring/pinky folded
    if (
      indexExt &&
      middleFolded &&
      ringFolded &&
      pinkyFolded &&
      (dThumbMiddle < palmSize * 0.28 || dThumbRing < palmSize * 0.28) &&
      !isHandPointingDown
    ) {
      return 'D';
    }

    // 'I' - Only Pinky UP, others folded
    if (pinkyExt && indexFolded && middleFolded && ringFolded && !thumbExt) {
      // 'J' if pinky is angled or hand sweeps, otherwise 'I'
      const isTilted = Math.abs(pinkyTip.x - pinkyMcp.x) > palmSize * 0.35;
      return isTilted ? 'J' : 'I';
    }

    // ==========================================
    // 2. DOWNWARD-POINTING GESTURES (P, Q)
    // ==========================================
    if (isHandPointingDown) {
      // 'P' - Like K pointing down (Index forward/down, middle down, thumb out)
      if (indexTip.y > indexMcp.y && middleTip.y > middleMcp.y && ringFolded && pinkyFolded) {
        return 'P';
      }
      // 'Q' - Index and thumb pointing down (like G pointing down)
      if (indexTip.y > indexMcp.y && thumbTip.y > thumbMcp.y && middleFolded && ringFolded) {
        return 'Q';
      }
    }

    // ==========================================
    // 3. HORIZONTAL GESTURES (G, H)
    // ==========================================
    const isIndexHorizontal =
      Math.abs(indexTip.x - indexMcp.x) > Math.abs(indexTip.y - indexMcp.y) * 0.9;
    const isMiddleHorizontal =
      Math.abs(middleTip.x - middleMcp.x) > Math.abs(middleTip.y - middleMcp.y) * 0.9;

    if (isIndexHorizontal && ringFolded && pinkyFolded) {
      if (isMiddleHorizontal) {
        // 'H' - Index and Middle pointing sideways together
        return 'H';
      }
      // 'G' - Index and Thumb pointing sideways (pinching horizontal)
      if (dThumbIndex > palmSize * 0.15 && dThumbIndex < palmSize * 0.45) {
        return 'G';
      }
    }

    // ==========================================
    // 4. K GESTURE (Index UP, Middle forward/up, Thumb between)
    // ==========================================
    if (
      indexExt &&
      middleTip.y < middleMcp.y &&
      ringFolded &&
      pinkyFolded &&
      thumbTip.y < indexMcp.y
    ) {
      return 'K';
    }

    // ==========================================
    // 5. CIRCLE & CURVE GESTURES (O, C, X)
    // ==========================================

    // 'O' - Closed circular loop of all fingertips touching thumb
    if (
      dThumbIndex < palmSize * 0.22 &&
      dThumbMiddle < palmSize * 0.25 &&
      dThumbRing < palmSize * 0.28
    ) {
      return 'O';
    }

    // 'C' - Curved C shape (fingers curved, thumb opposite, open gap)
    const isIndexCurved = this.isCurved(indexTip, indexPip, indexMcp, palmSize);
    const isMiddleCurved = this.isCurved(middleTip, middlePip, middleMcp, palmSize);
    if (
      isIndexCurved &&
      isMiddleCurved &&
      dThumbIndex > palmSize * 0.25 &&
      dThumbIndex < palmSize * 0.65
    ) {
      return 'C';
    }

    // 'X' - Index finger bent into hook / claw, others folded
    if (indexPip.y < indexMcp.y && indexTip.y > indexPip.y && middleFolded && ringFolded && pinkyFolded) {
      return 'X';
    }

    // ==========================================
    // 6. FIST-BASED GESTURES (A, S, T, M, N, E)
    // ==========================================
    const allFingersFolded = indexFolded && middleFolded && ringFolded && pinkyFolded;

    if (allFingersFolded) {
      // 'E' - Fingertips tightly curled touching thumb across bottom
      const areTipsCurledToThumb =
        dThumbIndex < palmSize * 0.3 && dThumbMiddle < palmSize * 0.35;
      if (areTipsCurledToThumb && indexPip.y < indexTip.y && middlePip.y < middleTip.y) {
        return 'E';
      }

      // 'A' - Thumb upright along outer side of index finger
      if (thumbUp && thumbTip.y < indexPip.y && this.dist(thumbTip, indexPip) < palmSize * 0.38) {
        return 'A';
      }

      // 'T' - Thumb tucked between index and middle finger
      const thumbBetweenIndexMiddle =
        this.dist(thumbTip, indexPip) < palmSize * 0.3 &&
        thumbTip.y > indexPip.y &&
        thumbTip.y < indexMcp.y + palmSize * 0.2;
      if (thumbBetweenIndexMiddle) {
        return 'T';
      }

      // 'N' - Thumb under index and middle, emerging between middle & ring
      const thumbUnderMiddle =
        this.dist(thumbTip, middlePip) < palmSize * 0.32 && thumbTip.y > middlePip.y;
      if (thumbUnderMiddle) {
        return 'N';
      }

      // 'M' - Thumb under index, middle, ring, emerging under ring
      const thumbUnderRing =
        this.dist(thumbTip, ringPip) < palmSize * 0.35 && thumbTip.y > ringPip.y;
      if (thumbUnderRing) {
        return 'M';
      }

      // 'S' - Thumb crossed over middle of fingers in front of fist
      if (this.dist(thumbTip, middleMcp) < palmSize * 0.35 && thumbTip.y > indexMcp.y) {
        return 'S';
      }

      // Default fist if thumb is outside
      return thumbUp ? 'A' : 'S';
    }

    // 'Z' - Index pointing up/forward, others folded, drawing
    if (indexExt && middleFolded && ringFolded && pinkyFolded) {
      return 'Z';
    }

    return null;
  }

  // Helper: Euclidean distance between 2 points
  private dist(p1: Landmark, p2: Landmark): number {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y, (p1.z || 0) - (p2.z || 0));
  }

  // Helper: Check if finger is extended
  private isExtended(
    tip: Landmark,
    pip: Landmark,
    mcp: Landmark,
    wrist: Landmark,
    palmSize: number
  ): boolean {
    const dTipWrist = this.dist(tip, wrist);
    const dPipWrist = this.dist(pip, wrist);
    const dTipMcp = this.dist(tip, mcp);
    const dPipMcp = this.dist(pip, mcp);
    return dTipWrist > dPipWrist * 1.12 && dTipMcp > dPipMcp * 1.25 && tip.y < pip.y;
  }

  // Helper: Check if finger is folded
  private isFolded(
    tip: Landmark,
    pip: Landmark,
    mcp: Landmark,
    wrist: Landmark,
    palmSize: number
  ): boolean {
    const dTipMcp = this.dist(tip, mcp);
    const dPipMcp = this.dist(pip, mcp);
    return dTipMcp <= dPipMcp * 1.15 || tip.y > pip.y;
  }

  // Helper: Check if finger is curved (like in 'C' or 'O')
  private isCurved(tip: Landmark, pip: Landmark, mcp: Landmark, palmSize: number): boolean {
    return (
      pip.y < mcp.y &&
      tip.y > pip.y &&
      this.dist(tip, mcp) > palmSize * 0.3 &&
      this.dist(tip, mcp) < palmSize * 0.75
    );
  }
}
