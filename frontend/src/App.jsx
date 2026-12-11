import React, { useEffect } from "react";
import { useDispatch } from "react-redux";
import Routes from "./Routes";
import DemoBanner from "./components/DemoBanner";
import { logout, setCredentials } from "./store/authSlice";

function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    const handleExpired = () => dispatch(logout());
    const handleUpdated = (event) => {
      if (event.detail?.token && event.detail?.user) dispatch(setCredentials(event.detail));
    };
    window.addEventListener("medms:auth-expired", handleExpired);
    window.addEventListener("medms:auth-updated", handleUpdated);
    return () => {
      window.removeEventListener("medms:auth-expired", handleExpired);
      window.removeEventListener("medms:auth-updated", handleUpdated);
    };
  }, [dispatch]);

  return (
    <>
      <DemoBanner />
      <Routes />
    </>
  );
}

export default App;
