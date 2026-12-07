import React from 'react';
import { LandingPage, LandingPageProps } from '../landing/LandingPage';

export const LandingView: React.FC<LandingPageProps> = (props) => {
  return <LandingPage {...props} />;
};

export default LandingView;
