import { Route, Switch } from "wouter";
import Protected from "./_core/Protected";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import NewAnalysis from "./pages/NewAnalysis";
import AnalysisReport from "./pages/AnalysisReport";
import Verifikasi from "./pages/Verifikasi";

export default function App() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/login" component={Login} />
      <Route path="/signup" component={Signup} />
      <Route path="/verifikasi" component={Verifikasi} />
      <Route path="/dashboard">
        <Protected>
          <Dashboard />
        </Protected>
      </Route>
      <Route path="/analisis/baru">
        <Protected>
          <NewAnalysis />
        </Protected>
      </Route>
      <Route path="/analisis/:id">
        <Protected>
          <AnalysisReport />
        </Protected>
      </Route>
      <Route>{() => <div className="p-8">Halaman tidak ditemukan</div>}</Route>
    </Switch>
  );
}
