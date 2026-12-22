import axios from "axios";
import jwt from "jwt-decode";
import {
  USER_LOADED,
  LOGIN_SUCCESS,
  TOKEN_REFRESHED,
  LOGIN_FAIL,
  USER_NOT_ACTIVE,
  LOGOUT_SUCCESS,
  ADD_CATEGORY,
  DELETE_USER,
  SIGN_UP,
  UPDATE_USER_DATA,
  AUTH_ERROR,
  SENDING_EMAIL,
  EMAIL_ERROR,
} from "./types";
import { returnErrors, clearErrors } from "./errorActions";
import { returnSuccess } from "./successActions";
import { activeCategory } from "./bmActions";
import { applyThemeToDocument } from "../utils/themeUtils";

// Setup config headers and token
const tokenConfig = (getState, method, data) => {
  const accessToken = getState().auth.token?.access;
  // console.log(accessToken)
  //Headers
  const config = {
    data: data,
    method: method,
    headers: {
      accept: "*/*",
      "accept-language": "et-EE,et;q=0.9,en-EE;q=0.8,en;q=0.7,en-US;q=0.6",
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  };
  // if token true, add to header
  if (accessToken) config.headers["Authorization"] = "Bearer " + accessToken;
  return config;
};

let refreshPromise = null;

const saveAccessToken = (access) => {
  const stored = JSON.parse(localStorage.getItem("token")) || {};
  delete stored.refresh;
  stored.access = access;
  localStorage.setItem("token", JSON.stringify(stored));
};

// Single-flight refresh: concurrent calls share one POST so a rotating
// cookie is never replayed (which would 401 due to BLACKLIST_AFTER_ROTATION).
const refreshAccessToken = () => {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`/api/login/refresh/`, {}, { withCredentials: true })
      .then((res) => {
        const access = res.data?.access;
        if (!access) throw new Error("Refresh response missing access token");
        saveAccessToken(access);
        return access;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

const isTokenExpired = (token) => {
  try {
    const { exp } = jwt(token);
    return !exp || exp <= Math.floor(Date.now() / 1000) + 60;
  } catch (e) {
    return true;
  }
};

const loadUser = () => async (dispatch, getState) => {
  let accessToken = getState().auth.token?.access;

  // Refresh proactively when the access token is missing or about to
  // expire; the HttpOnly refresh cookie keeps the local session alive.
  if (!accessToken || isTokenExpired(accessToken)) {
    try {
      accessToken = await refreshAccessToken();
      dispatch({ type: TOKEN_REFRESHED, payload: accessToken });
    } catch (refreshErr) {
      dispatch({ type: AUTH_ERROR });
      return;
    }
  }

  if (!accessToken) {
    dispatch({ type: AUTH_ERROR });
    return;
  }

  let user;
  try {
    user = jwt(accessToken);
  } catch (e) {
    dispatch({ type: AUTH_ERROR });
    return;
  }

  dispatch({ type: "USER_LOADING" });
  try {
    const res = await axios(
      `/api/users/${user.user_id}`,
      tokenConfig(getState, "get"),
    );
    dispatch(returnSuccess(res.data, res.status, "SIGNUP_SUCCESS"));
    dispatch({ type: USER_LOADED, payload: res.data });
    if (res.data?.options?.theme !== undefined) {
      applyThemeToDocument(res.data.options.theme);
    }
    if ((await res.data.categories.length) === 0) {
      dispatch(updateCategories(["MyCategory"]));
    }
    if (!localStorage.getItem("activeCat")) {
      dispatch(activeCategory(res.data.categories[0]));
    }
    if (!res.data.options) {
      const data = {
        theme: 1,
        loclization: "en",
        settings: {},
      };
      dispatch(updateUserOptions(data));
    }
  } catch (error) {
    if (error.response?.status === 401) {
      dispatch({ type: AUTH_ERROR });
    }
  }
};

const signUpUser = (data) => async (dispatch) => {
  const config = {
    method: "post",
    url: "api/register/",
    data: data,
  };
  // console.table([...data])
  try {
    dispatch({ type: "USER_LOADING" });
    dispatch({ type: SENDING_EMAIL });
    const res = await axios(config);
    if (res.data) {
      dispatch({ type: SIGN_UP });
      // Backend returns email_sent=false when the activation email could
      // not be delivered (SMTP down) -- the account still exists, so this
      // is NOT a request failure; Signup shows <EmailError /> for it.
      if (res.data.email_sent === false) {
        dispatch({ type: EMAIL_ERROR });
      }
      // returnSuccess(status, id): pass the literal id so Signup's
      // success.id === 'SIGNUP_SUCCESS' gate actually fires (the previous
      // 3-arg call left id as the numeric HTTP status).
      dispatch(returnSuccess(res.status, "SIGNUP_SUCCESS"));
      // localStorage.setItem('ytpw', 840);
      // localStorage.setItem('playerVolume', 50);
      // window.location = '/login';
    }
  } catch (err) {
    // Request-level failure (validation 400 etc.): conclude the signup
    // attempt (stop the spinner, clear any stale emailError) WITHOUT
    // raising the emailError flag -- EMAIL_ERROR now means "activation
    // email could not be sent", which would be wrong here.
    dispatch({ type: SIGN_UP });
    dispatch(
      returnErrors(err.response?.data || { detail: "Server ei vasta. Käivita BookmarkerDjango (./run.sh)." }, err.response?.status || 0, "SIGNUP_ERROR"),
    );
  }
};

const loginUser = (data) => async (dispatch) => {
  var config = {
    method: "post",
    url: `api/login/`,
    data: data,
    withCredentials: true,
  };
  try {
    dispatch({ type: "USER_LOADING" });
    const res = await axios(config);

    if (res.data.email === "not_registered") {
      dispatch(returnErrors(res.data.msg, res.data.status, "LOGIN_FAIL"));
      return dispatch({ type: LOGIN_FAIL, payload: res.data });
    }
    if (res.data.email === "not_verified") {
      dispatch(returnErrors(res.data.msg, res.data.status, "USER_NOT_ACTIVE"));
      return dispatch({ type: USER_NOT_ACTIVE, payload: res.data });
    }
    dispatch({ type: LOGIN_SUCCESS, payload: res.data });
    window.location = "/";
  } catch (err) {
    dispatch(
      returnErrors(err.response?.data || { detail: "Server ei vasta. Käivita BookmarkerDjango (./run.sh)." }, err.response?.status || 0, "LOGIN_ERROR"),
    );
  }
};

const logout = () => async (dispatch) => {
  // Roadmap step [2.2]: tell the backend to blacklist the refresh token
  // carried by the HttpOnly cookie and expire the cookie itself.
  // Fire-and-forget: local state is cleared regardless of network state.
  try {
    await axios.post("/api/login/logout/", {}, { withCredentials: true });
  } catch (err) {
    // Already logged out / cookie gone -- nothing to revoke server-side.
  }
  dispatch({ type: LOGOUT_SUCCESS });
};

const updateUserOptions = (data) => async (dispatch, getState) => {
  try {
    const res = await axios(
      `/api/user/options`,
      tokenConfig(getState, "put", JSON.stringify(data)),
    );
    if (res.data) {
      if (data?.theme !== undefined) {
        applyThemeToDocument(data.theme);
      }
      dispatch(loadUser());
    }
  } catch (err) {
    console.log(err);
  }
};

const updateCategories =
  (updatedCategories, category) => async (dispatch, getState) => {
    const token = getState().auth.token?.access;
    const user = jwt(token);
    const data = { categories: updatedCategories, category: category };

    try {
      const res = await axios(
        `/api/user/categories/${user.user_id}`,
        tokenConfig(getState, "put", JSON.stringify(data)),
      );
      dispatch({ type: ADD_CATEGORY, payload: res.data });
      dispatch(clearErrors());
    } catch (err) {
      dispatch(
        returnErrors(err.response?.data || { detail: "Server ei vasta. Käivita BookmarkerDjango (./run.sh)." }, err.response?.status || 0, "CATEGORY_ERROR"),
      );
    }
  };

const updateUserData = (userdata) => async (dispatch, getState) => {
  const token = getState().auth.token?.access;
  const user = jwt(token);
  let data = userdata;
  try {
    const res = await axios(
      `/api/users/${user.user_id}`,
      tokenConfig(getState, "put", JSON.stringify(data)),
    );
    dispatch({ type: UPDATE_USER_DATA, payload: res.data });
    dispatch(returnSuccess(res.data, res.status, "UPDATE_USER_SUCCESS"));
  } catch (err) {
    dispatch(
      returnErrors(err.response?.data || { detail: "Server ei vasta. Käivita BookmarkerDjango (./run.sh)." }, err.response?.status || 0, "UPDATE_USER_ERROR"),
    );
  }
};

const deleteUser = (id) => async (dispatch, getState) => {
  try {
    const res = await axios(`api/users/${id}`, tokenConfig(getState, "delete"));
    if (res.status === 204) {
      dispatch({ type: DELETE_USER });
      dispatch(returnSuccess(res.data, res.status, "DEL_USER_SUCCESS"));
    }
  } catch (err) {
    dispatch(
      returnErrors(err.response?.data || { detail: "Server ei vasta. Käivita BookmarkerDjango (./run.sh)." }, err.response?.status || 0, "DEL_USER_ERROR"),
    );
  }
};

const authError = () => async (dispatch) => {
  dispatch({ type: AUTH_ERROR });
};

export {
  signUpUser,
  loginUser,
  loadUser,
  tokenConfig,
  logout,
  updateCategories,
  deleteUser,
  updateUserData,
  updateUserOptions,
  authError,
  refreshAccessToken,
};
