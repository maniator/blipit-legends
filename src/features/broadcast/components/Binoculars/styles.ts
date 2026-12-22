import styled from "styled-components";

/**
 * Drawn at once, without a fade: an animation over the 3D picture makes it stutter. It lies under
 * the score and the buttons, which come later in the page, and lets every touch through.
 */
export const Eyepiece = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    circle closest-side at 50% 50%,
    transparent 91%,
    rgba(0, 0, 0, 0.55) 95%,
    #000 98%
  );
`;
