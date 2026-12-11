import React from 'react';
import { Composition } from 'remotion';
import { Video, TOTAL } from './Video';

export const Root = () => (
  <Composition id="Main" component={Video} durationInFrames={TOTAL} fps={30} width={1280} height={720} />
);
