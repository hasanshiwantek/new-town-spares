import React from "react";
import TopHeader from "../Header/TopHeader";
import Navbar from "../Header/Navbar";
import LinkHeader from "../Header/LinkHeader";
const Header = () => {
  return (
    <header>
      {/* <TopHeader /> */}
      <Navbar />
      <LinkHeader/>
    </header>
  );
};

export default Header;
