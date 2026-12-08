import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "@/lib/axiosInstance";

export const getBlogs = createAsyncThunk(
  "storeFront/getBlogs",
  async ({ page, perPage }: any, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/blogs/blog-posts?page=${page}&perPage=${perPage}`);

      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch blogs"
      );
    }
  }
);

export const getWebsiteSeo = createAsyncThunk(
  "storeFront/get-website-seo",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/store-setting/get-website-seo`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch web pages"
      );
    }
  }
);
export const visitorSession = createAsyncThunk(
  "visitor-session",
  async (data: any, thunkAPI) => {
    try {
      const res = await axiosInstance.post("web/visitor-session", data);

      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Login failed"
      );
    }
  }
);
// GET STORE PROFILE
export const getStoreProfile = createAsyncThunk(
  "storeFront/getStoreProfile",
  async (_, thunkAPI) => {
    try {
      const res = await axiosInstance.get("web/store/profile");

      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch store profile"
      );
    }
  }
);

export const getBlogById = createAsyncThunk(
  "storeFront/getBlogById",
  async ({ id }: { id: any }, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/blogs/blog-posts/${id}`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch blogs by id"
      );
    }
  }
);
export const getWebPages = createAsyncThunk(
  "storeFront/getWebPages",
  async ({ page, perPage }: any, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/webpages/web-pages?page=${page}&perPage=${perPage}`);
      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch web pages"
      );
    }
  }
);

export const getWebPageById = createAsyncThunk(
  "storeFront/getWebPageById",
  async ({ id }: { id: any }, thunkAPI) => {
    try {
      const res = await axiosInstance.get(`web/webpages/web-pages/${id}`);
      console.log("Web Pages data by id: ", res.data);

      return res.data;
    } catch (err: any) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch web pages by id"
      );
    }
  }
);
export const fetchProductReviews = createAsyncThunk(
  "reviews/fetchProductReviews",
  async (productId: number | string, thunkAPI) => {
    try {
      const res = await axiosInstance.post(
        `web/reviews/web-reviews?productId=${productId}`
      );

      return res.data;
    } catch (err: any) {
      return thunkAPI.rejectWithValue(
        err.response?.data?.message || "Failed to fetch reviews"
      );
    }
  }
);
// 2. Initial State
const initialState = {
  blogs: [],
  singleBlog: [],
  webPages: [],
  websiteSeo: null,
  singleWebPage: [],
  loading: false,
  error: null as string | null,
  reviews: [] as any[],
  storeProfile: null,
  storeProfileLoading: false,
};

// 3. Slice
const storeFrontSlice = createSlice({
  name: "storeFront",
  initialState,
  reducers: {},

  extraReducers: (builder) => {
    builder
      .addCase(getBlogs.pending, (state, action) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getBlogs.fulfilled, (state, action) => {
        state.blogs = action?.payload;
        state.loading = false; // <-- Add this!
      })
      .addCase(getBlogs.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })

      .addCase(getBlogById.pending, (state, action) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getBlogById.fulfilled, (state, action) => {
        state.singleBlog = action?.payload?.data;
      })
      .addCase(getBlogById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // 
      // get all web pages
      // 
      .addCase(getWebPages.pending, (state, action) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getWebPages.fulfilled, (state, action) => {
        state.webPages = action?.payload;
        state.loading = false;

      })
      .addCase(getWebPages.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // get Website Seo 
      // 
      .addCase(getWebsiteSeo.pending, (state, action) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getWebsiteSeo.fulfilled, (state, action) => {
        state.websiteSeo = action?.payload;
        state.loading = false;

      })
      .addCase(getWebsiteSeo.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })

      // get web page by id   
      .addCase(getWebPageById.pending, (state, action) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(getWebPageById.fulfilled, (state, action) => {
        state.singleWebPage = action?.payload?.data;
        state.loading = false;
      }
      )
      .addCase(getWebPageById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })


      // fetchProductReviews
      .addCase(fetchProductReviews.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchProductReviews.fulfilled, (state, action) => {
        state.loading = false;
        state.reviews = action.payload?.data ?? [];
      })
      .addCase(fetchProductReviews.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || "Failed to fetch reviews";
      })
      // GET STORE PROFILE
.addCase(getStoreProfile.pending, (state) => {
  state.storeProfileLoading = true;
})
.addCase(getStoreProfile.fulfilled, (state, action) => {
  state.storeProfileLoading = false;
  state.storeProfile = action.payload?.data ?? action.payload;
})
.addCase(getStoreProfile.rejected, (state, action) => {
  state.storeProfileLoading = false;
  state.error = action.payload as string;
});
  },
});

export default storeFrontSlice.reducer;
