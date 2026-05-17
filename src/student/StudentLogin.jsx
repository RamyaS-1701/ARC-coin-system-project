import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './StudentLogin.css';
import { getApiBaseUrl } from '../utils/apiBase';

const StudentLogin = () => {
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();
    setError('');
    if (!studentId.trim() || !password.trim()) {
      setError('Please enter Student ID and Password.');
      return;
    }

    (async () => {
      setLoading(true);
      try {
        const apiBase = getApiBaseUrl();
        const r = await fetch(`${apiBase}/api/admin/student/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ studentId: studentId.trim(), password: password.trim() })
        });

        // if response is not JSON (e.g. HTML from dev server), surface helpful message
        const ct = r.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          const text = await r.text();
          console.error('Login response was not JSON:', text.slice(0, 500));
          setError('Unexpected response from server (not JSON). Check server logs.');
          return;
        }
        const data = await r.json();
        if (!data || !data.success) {
          setError(data && data.message ? data.message : 'Invalid ID or password');
          return;
        }

        // Choose identifier to fetch authoritative student record: prefer _id returned by login, otherwise roll
        const returned = data.student || {};
        const identifier = returned._id || returned.roll || studentId.trim();

        // Fetch fresh student details from backend (this endpoint omits password)
        try {
          const apiBase = getApiBaseUrl();
          const rr = await fetch(`${apiBase}/api/admin/student/${encodeURIComponent(identifier)}`);

          const ct2 = rr.headers.get('content-type') || '';
          if (!ct2.includes('application/json')) {
            const txt = await rr.text();
            console.error('Student detail response not JSON:', txt.slice(0,500));
            setError('Unexpected response fetching student details (not JSON)');
            return;
          }
          const payload = await rr.json();
          if (rr.ok && payload && payload.success && payload.student) {
            try { localStorage.setItem('student', JSON.stringify(payload.student)); } catch (e) {}
            navigate('/student');
            return;
          }
          // If fetch didn't return fresh data, fall back to what login returned
          if (returned && Object.keys(returned).length) {
            try { localStorage.setItem('student', JSON.stringify(returned)); } catch (e) {}
            navigate('/student');
            return;
          }

          setError(payload && payload.message ? payload.message : 'Failed to load student details');
        } catch (fetchErr) {
          console.error('Error fetching student after login', fetchErr);
          // fallback to storing returned student if present
          if (returned && Object.keys(returned).length) {
            try { localStorage.setItem('student', JSON.stringify(returned)); } catch (e) {}
            navigate('/student');
            return;
          }
          setError('Server error while fetching student details');
        }
      } catch (err) {
        console.error('Login error', err);
        setError('Server error during login');
      } finally {
        setLoading(false);
      }
    })();
  };

  return (
    <div className="login-container">
      <div className="left-panel">
        <img
        src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBwgHBgkIBwgKCgkLDRYPDQwMDRsUFRAWIB0iIiAdHx8kKDQsJCYxJx8fLT0tMTU3Ojo6Iys/RD84QzQ5OjcBCgoKDQwNGg8PGjclHyU3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3N//AABEIAJQAtgMBEQACEQEDEQH/xAAcAAACAwEBAQEAAAAAAAAAAAAABQQGBwMBAgj/xABOEAABAwMCAwUEBgQJCAsAAAABAgMEAAUREiEGMUETUWFxgRQiMpEHFSNiobEWQnKSJDNSVbLB0dLwU2R0gpOU4fEXNUNFVFZjc6Kzwv/EABoBAAIDAQEAAAAAAAAAAAAAAAACAQMEBQb/xAA7EQABBAADBAcGBQMEAwAAAAABAAIDEQQhMRJBUWETIjJxgaGxBZHB0eHwFCMzQlJykvEkQ2KCFTRT/9oADAMBAAIRAxEAPwDcaEIoQihCKEIoQihCKEIoQo8qWxEaU7JdQ02nmpZwBSOkDTR1QqbdfpMtUd32e3Mv3F87BMdOcnw76vbhsQ8bVBo4uPw/wix3qgXm4TFTVXi9tj21RIiQVnIY++sdMdARufKr4ImvaYYTY1c7jyH3klcd59yQw7g/GmOSf45Turt0u7h4H4grz/OujLAySPYOQGlbiNKSgkGyrdw1xBI4ZBkw2JE6yP8AvFCd1RVdUq8u/YHnXMli6Z9Ehso14O5+PlonGQ4hX+ycfWK7lKW5KWHVckPbZPgetZpGTQ/qMIHEZhSCDoVaELCxlJBHhShwIsIX1TIRQhFCEUIRQhFCEUIRQhFCEUIRQhFCEUIRQhfKzpGTyqCQBZQqRxNx61Dk/V1jaM+4KyAlG6Unxx3f4xTRxPlZ0hOwwbzv7vn5IJAy1Kzi9TzKeU7f567lJB92HHXpabP3l/3QfOt2HicP0G7I/k7N3u+fuSk8TZS528SihTUUNwWSMFEUaNXmrmfnWkYOO7k6555+WiXaO5LgACSNieZrWlR0xUIXWNIfiOh2K84y4P1m1lJ/ClkjZI3ZeLHPNSCRopqro3KGm6QmZOebzYDT3zGxPmKzDDOYbgeW8jmPPMeBTbQOqsFgvl0tCVOWSYbjDbGpyG+MPNpHPA32HenI8KwzQxl35rejcd4zaT5eefNMCd2YWn8K8VwOI42uMvS+ANbK8ak/21lka+F/Ryij5HuTZHMKwipUIoQihCKEIoQihCKEIoQihCM0IRmhCKEL5WQE5JwOtQSALKFlnGnFsm6zl2OwOBDaQQ/K16QkD4t+gHU/LeroYW7H4ifs7hx4fQIvPZCokqa1Hjqg2oqTHIw8+fdXK8+5Pcn510o4XPcJZ9dw3N+vNVk1k1Q4sV6W8liK3rcI91AIGfLNaJZWRN2nmgoAvIKceHb0n/ux7OM4GCceWc1nHtHCnR4TdG4blBYivyJIjMsqVIJI7M7Kz3YPXwrQ+RjG7bjklAtfU2DLt60onRnGFqGUpWOYqIZ4pgTG6wEEEar6k26ZEjokSYy22V/A4VDCvLeoZPFI4sYbIUkEZldBZrl7MH/YnNBSFgDdWk8lafix44pPxkG1s7Wen2dEbJUQFyNISpKltPNKylSThSFDuNXmnt4gqMwncKU7Nlty4C0xL00cpKPdTLHM7dF+HJXga500QhYWSDaiPvb9Oe7uTg3mNVrPBHFjPEURTboDU5nZ1o8/PHPnXPlidA8McbB0PH780/azCteaFC8yKEWjIoQjIoQvaEIoQihCKEKgfSXc7nBl2lm1yzHVKcLZxyOcYzUwxxvfJ0osBtoJNZKnK4lvDa1IVxYnUlRSQYi+YOO6tIwzCLEB/v8AqjbIy2vJA4pvH/mxn/d1/wB2p/Ct/wDg7+76qNo/yHuXj3Et2eZW05xVHKFpIUCysbfu1H4Vm+F3vHzRtcwlUdgymzabQ4hTWkLly1gpDu+wxzCAcYHU5NaHO2HCecZ6Nbw+p38NyXXqtXRzhOWEfYSGXl8gghSM+AJGDUf+SaD12kDwU7BSy3tOM3uE08hTbqJbYUlQwUkLHStUzg7Dvc02CD6JQOsFZeK1Kb47t64+zv2KUkc8FRyPlXG9mhjvZjw/TP0Vst9IFG49S0nidlTenUtLZWR36tj54Aq32KXHBEO0z9FE36lp3eG0cVcPvOR0fwyE84kJ66kkhSfIgZHpXPwjj7OxQDj1HAeenuVjvzGKoRkocNlbewW+1VkEbYLgzXektvTlutfBZx+2034st0208QqvrRV2SnkuIeTzaIAGg+G2O7BxWD2ZPDiMIMI7WtOPPvtWyNc120ElagSbxPlOw2x2ZcUtbjh0pQCSRk/1V0TNHhY2Nk1rTeVXRcVOXwnJGA1LYU7kaUlKkHPTCiO/yqke0W5ktNeB+KnYIXsG5PKkouDMxmBeI50OrfOlL6eWo/fBGCOuxpZIWsb0eyXRnMVq08ByOo9yAd+9Of0u4k/n60/v/wDCqfw8P8JFO07iF6OLuJP5+tP7/wDwqPw8P8JEbTuIQvi3ikMPOtXa3PhlHaLS0rKgnIBOMeIqRh8OXBpDxeWanadRK0ngmfKufDUKbNXrfdb1KIGN6yFuxI9gNgGvcp1AKfUyhFCEUIRQhZz9Km1x4eV3TE08Gs39BQdB3rKrgMXCX/77n9I124P0Wdw9FUdVwqxQiigpTzhWc1HlOxnlBsSQlKVk4AUDsCemckZ78Vgx8RLRI39t5ct58EzDSa8Rxbo2tyVAkvBtLHZvsIURoAzkpHUdSRuN6x4R+GPUe0a2D8z9hM4HUKs2tSnLtBK1lRVJbyVHOfeFdTEioHhvA+iRvaC0hcyOnjVUWQwyXVxkqYeKRrCsnIz4jl5V5FsTz7NEjSa2jY3blqsdJRWf3iPJjcQOsznS88H0kuq5rBIwflXqcLJHJhA6MUK04LM4EPzTLhy7/VXE0oOKxHkyFtufdOs6Veh/OsntDB/icG0tHWaAR7swmY/ZfyXXjC2NtXmJEjAAP6lpHQFS8kfOk9lYkuwz5H7qHuCJWgOoJjwpxV7SWrVdka1L+ybeVyX00rH4ZrJ7R9liO8TAaGtcOYVkct9VyrkyPKt/EsiHZ1upcQ8UtJbVg4xnfwAPXurrwyRz4Rss4FEZ2qXWHbIVmhNKttqzcZZc7NSnHHVKKtOce4knc8vUmuY9zXzflNonID4n49yeqGao82R7VMkSNOntnFL05zjJzXeij6ONrOAHkqibzXH1qxQj1qEJlaN2brn/AMAsf/NFZcV24v6h6FM3etr+jwY4Ntfiwk1x3/rSf1FWftHcrLQhFCEUIXh5VBQs0+kyS1Mvdmt8ZQXKYfDzo6IQNySemwNPhyKllPZ2dnvJ4IO4LOWoxut8dZjuISl151aXFbpCQScnwxXXMn4fDNc4ZgAV4Uq62iaUeZCkQ5SY0hopdUcI7l55aT1q2KZkrdtpyHl38FBBBoqwI4PlKjIStTTcnmokqKeZ2yBjlj8a5f8A5Vok4t8LtWdEaSW5Webbx/CWNTStu0QdST610IMXFNkw58Dkkc1zdVcbQuT9TQXZRWmQlJIKshWkH3c+mK40rWdO9rOz935qzOhaQXVqLar/AB5SmllpWmQGWSBhQVuN+mRmt+HMk+HdGCLGVngRlokOTrXK+31u5XNm4xWno0hsJxrUFJ93rsM1OCwBw8DoHkOB+Kl79p1hd75f4N4lRJL0CUy6wRq7NxBDgBBxy23zv3Gq8JgJsKx8bXgg8jluQ+QOIKSXBxiRMfejocQ26tS9DhBKSSSRkdN66MDXsjDXmyPgkJBJpMnL4p+ZaZUhCluQUpSo7faAKyPXAx6VkbgQxkrGaP8AK0xfZBK9RcLWLoLmI0lt5LnaiGkpLRXnIOvmE53xpzUHD4nofw+0CKra313ca5o2m3tJ3YUlcVy4vEGTcHFLWvuQFEBI9QSfSsk9B4iHZZkO/im58Uv41Mnt4rQQoxOxCkYBwXMkHPjjHzq/2ZsU91javyyUSXkosPha5ykBSkNsZGQHVHV+6ATVsntKCPSz6e9QGOX3xLYha0pkxUuqhBKQ447sQvy7qXA44zkxyVtbq0r5oe0NzGigW+0Sp8d2S0kJYbQpYWvbtcDOE99aJ8VHC4MOZ9O/5KA0kWvuz5Ma7Y94+wKOyfvoqMVk+K/5fAobvW0/R2+w9wlbkMOpX2bKULwd0qHMGuO8bM8jTrtE+B0Vu4Kz0KEUIRQhJOLr6zYLI/Nc3UBhCc4yqoEbpnCJmrvu0WALKxG6SHmIy0PLzPuGHpi+qWzulvwzsSPIV08Mxsjg5o6jMmjmMifgEhvxK6cG6PrhzX8XsytP7yc/hmj2nfQiv5fA0iPVXRDriVKbK0BSVYwVFJPjmuIY2mnVkfFWglfMhBU3q0EaVYIJ+f45GcU0RAOzeo+/LOkHiocX2mOt5RmvOJWfcSQlIQO4Y5+tP0IPazUbXBSEpW+VKLnwjKlK5+lS5zY6AGvBAsqpcWpkiWy7J7FsFGllgL1LSjOdSsbZJNdX2c5hYQ3Piay8O5VvtIa6CRFCF6QQASCArkSMA0WM+SDkvKEIqUK9cOsSfq5hpamHGSPsH23NtzkoWDuCCTXn8XK0SlwBveK8weCuaDVJih11gkIcUkj+ScVUWxyZkKbIUZpp8PuqdlOSAtWUNrQkdn4Ajc0NbsKDmmKtbWUBIOMZJVgEefXr8qzANkpxPl91knzC+UKDy1FwpLaeo5b8/wAM1Lmhrabqfv1Ud6zKHJeiPNSIy9LjZ90/45jpXq5YxK0tfoVnGWYVx4XvaLDcmLlHGi1z1dnIYB2jvc9vDqPDyrjzxOkGwc5GZg/yb8/j3q0EDuK2ptxLiErQQUqGQR1rI1wcLCnRfdMheHlQULKPpAnt3HiluG970O2NKkvozsojofPYetPACI3yN7TjsD5oOoWcyH3ZUh2Q+rU66srWfE867sbGxsDG6DJVE2bUqyIkLu0QQwrtg4FZT+qnO5PhjPzqnFuY2B5fpX+PNMwEkUtCSl0LKgcIJ+NKgdh3ZrzxLC0NOvirKN2u4h+0MOSO2ASARpQCrYDlnr6c6znEiJwj2fen2LF2lyilLeslZTjOzSyfkE5rcH2aGvgk2UluHET0FQTDhPtrXkJeltlGr9lPX1PpWyLBNnH5jwRwB+PySF1aKqHKlFS1KWs81LJUo+ZPOuu0UKCRCQVLCG0la1HCUpGSo9wHfRuJO5GqaNWNZkNxpU1iLKcWEJZwXXAT3pTy9T0rG7GjZL42FzRneg89fBMGplNNvucNyJHnLbTbU6mlKikjshhC8YVk5VhefE7Vih6fDyCRzLMmRF79Ru4ZJzRsDckr9sdbYXIjuNSoyPjdYOQj9oc0+tdJmJaXbDwWu57+46FVkKFv1FaFCmWq6SLQ8t6MoBK0kLQrOlQ/t8elZ8Rho8S0NeM9338FLXFuit0C4JmNBSokuMojIC2VKQfEKA/OuTKx0ZPWDu4i/EWrBmmcVkPSENhwpV8WQlW2PTb1rHNiGsjJqwmDc6Uh1lcYqZDiVkbpO2cHoQf6qpbK2QCRwoH7sFNskZBKL8ib9TS+x1doQCQkjJTkajjyrdhnxGZm0cvju81XTqpUEYwMcsbb5r0VKkJlYyl59y2vbMzkdnk8kuDdtXz28lVjxgLGiZurM+8bx7kzc7ata+i27rn2IRJJJkQj2SyeZA5Vyp4xFOWt0d1h4/VWDNqu1KhfLitLaldwzSvdstJ4KRqvz9d5Rdj3iZzXOuPYZ/8ATbyr89FdHDR06KP+Lb8TX1SOOp5pB1rqKtXXh6Iu2WeJOVoSJ7o1uE6S2kZKMHB54PzHKvJ+18R0s5iGjPXeu17Kga8PJ7QFjenBWFsrCk6XQAdT6NkAq/WUCckYPzFc5ksjOyVrkwkT32RY5HWhuyGvcubwSHVhOwyQPSuzGSWAneuCas1kF9JbfUMpS4R90Heoc6IZGvJGaHGkKZU3MTraWPejr31+fd+dKHEm4tRv+HPuR3qh3q3fV08sNlS21hKmdsqIOwHic7eNd7DT9LFtOyrX59yqI61BdpDv1MlUOIse2kaZMpJ3QeraD0x1PU92KqjYcWRJIOrqB8T37huQerkFK4QgpW6/KUMIQgtNAHGVke8fDA696hVHtSchrY9bzPcPn6BNGLNlSYNvjtS2HopAebbSt6Kc6XGlpwoJJ32yR3ZG+KrlxEjo3NkzBOTuBGnv1+akNFpbNjyLbPdehIdZVGcDfag8yeWO8KGCR41rieyeINkIIdn8/cd6UjZ0XKW01MiruEZtLK2lAS46B7qCTgOJ7kk7EdCfGnie6J4hebB7J7tx5jXmFBoi054UtzCGEXGSnWtwkMDGdABxrweZznHlWTHzSOcYmaDXnyTNaKsqxraeUfdKnM7hSSTmucHRAURRG5PRXJWtJwsLT4KzVg2ToozQkbIOpOEuDUlWSVpwchOOZ2zWXFSvjrYytbcFDFMXtkbfA3kM96iKlOiEJMf7NJbSW1OHJWQrlp5EnoRzrA5znnrElehiwsUcnRVvNgd2t65bxuVb4qtarXcsaUJS+gOhLYwlKj8QHhn869V7MxRxEFnVuR+C8liGsbKdjs7knC1tEONnC0e8nzG4rokBw2ToVRpmtJ4Ck+z8fz2EHDUxoSEpHL3gFf8A7rgyg/hoXHUEt+/cFd+4haxVaFylZ9mdxz0mqp/0ndyluq/Os8Ys8EZ5yZOrz1Jrtw/rvv8Ai30KrOnvS+RHfYYLjzDzSDsFONqSCemCa1NkY52y0gnvSkGlociPNW3EacYj/VrCUaQVbKTpwCfHuFeFkcDI8nWz6r1OCOHih/LJ6Qj6rpFcKhsUsguNgqzqUhRSAUkDY5+HuAx3VXs5p5gG62cneIBOfLjzX24t0JLgbS2knOpKR+ddhrIz1bvxXmbK7W1EeZOZhy31JdkkpjqzzUkZIqXsdn0dADXxUgjemcnh28MSFKjR7fJbUCVKK1JUDg42xjnjrVboyW0SbHCqReap9wt9+ZmPXW4WdbDkWOExkMI1p1kkBQxn4ck/Kui3oWsEDX2HHrE5ZfXRIbJJpUgaWyW9wsfqEb/LnXbuxYVeitEFXY3aNZgDkR1sLKf8svCj8ikD0rjTDbgdiTxB/wCoyHlmrBqGqS80JKkkFEefHWVe+Nlb4WFd4OTnqCfMVS13Rg2NpjssvI/evmpq1w4nL3YtTGVuNuLT7LI1ApWtCSotk533AI8cZ61b7PDdsxEXXWHCyOt5nwQ85X70ksK3TcmjGYdlJyW3WmklepCtlAgeH5CujiwDEQTR1HeMwqm6q+2Gy8SRmlwfqlhUeOHAxIkL0lfvEpB7hv3VxsUIpSJQ426rA3cVc0kZFPv0fdiwJEq7uxozLSS852BUrAAyeeO6sxZISNg7qzUghIe2IOWlktq3QknIwdxtVrWAjMZ71Fr6cUpCNLqUM6sAjTpK8nGnwzkDPSsWJDdkFpvOl0PZ19KRW73czxHJLUMrlweyMTU+NYTgnShQITjV/KwO/fA8ax2AV6N0jYZdrbpuV8TdnThz3Jdxs9Neiwl3JlDbiHFIStJ3cBGeXTcfjXb9hVtyNGlWvN+1YcPGWuhdd34KsPNOsD7dlxvKSQHEFOfmN69G1zXHI2uU7JX3glB/6QYgG5atjQX4fZt/21w5j/pRzkPqVaO34fJbEKpQvlwakKSeoxUObtCkA0VgN/hllq7RMe/BuBeIPVp3P5KA+dbsHJbonn9zK8W/ZSvGo4H1UKJepmttpwNvBeGl9qnUVoOBhR67d+a0yYKKiRYOuWVHXJQHEK5W+YlbGGkJWW3DHWMYUVIOkZPXKQD/AMq4E2Ea51uyvre/O/ULUzEyNFA6eSkLdS26nshjRqB06QlRPfhO/wCHKqY8Fo4lXyY5z2OaRrXHdwzXBpSkHKFYPLwI8a3vYHZFYbS6/QJD0qPc7Y8pMmKhLrUc8tjq9wjrnOQeYqzCTNYx0UwycaJ38r7uO5DxeYWp2eWxfbZDujK1p7VsH3VY0nqD5Gs0kH5nW7QyU7VBS231gNoCe0UQrJyAdjikD3ZCrPyU0kPG9p+vLNIioirRLCO1YeCRspO4GfHFWQT9BMDs5b+7egjJZQypLl8t10bQkCYkuqSeQdAIWPnvj71dNwrDSQE9n0Jy8vRV/uBXa7T5sSBb1oWQXApWl5CVONbDCSTvlOSAeeMZqvC4eKSV9i6ysZA65jvrPdakuIAX1Zba7d5Vutjilreuboly3FnJ7BOdIPnufUVa94aXPbozqtHM6qANBxzW1w29EZKWOyZbBIShLewwcd9cdoe4XfkrMgu7C1l1xC1A6cYIGOYp2E7RBUFUr6UJj0hhiwQintZYLshSjgNspPM+Z6dcVrhc2M9K/Qacz979yU55JDEa9ggRmG3nHnEoI7ZYwdOdgAOX54xWZ/50rnEUOG66+/FN2RkgagCUrU2VD4k4yPHeiWISs2VZBMIpA8i+S9TGipj60x2yQAlXuhODjnjGNx6CsYwh29lzl0H+1pjmPUn796VX6ciJrcaaaVIjKQCCDhtTgPyUEoAHdk10cFhGnqDJrr8dmvIkrnTzvlzedFXTIkXl+LBXgNqdCUISTgE7FW5O+Oua63RswzXSjX7yWfNxAWh/Rmz7bxNebt/2evsWx4DYfgBXKnBYyGHgCT3n/JVoN7Tlp1IoXh5UIWW/SPCRbeII90dRmFObMSUQM4B6/hn0FWYcPe10Te0DtN7xqEHLNZxJYct1wLDwClsLBznZYBBBB7iMH1rsxyNni2hoR7t1eG9VEbJopxAflRbou4QHmFRX1lbqXHEpwCclKgTkKGeYzyrDK1j4BDKCHAUKHpyKcWDYT+PcYElxLcaY0SpWlCFEpUfTFY3MlY23sPwTZEqUsNpwEq1K5k4wPSq2lxzOiDouigMMrDyUHsxg75B3OaqDu02rzUkKT9G92RFv13sRIDS31vxk9Af10j8/nW2Vh6KOU7xR8NEoOdK9rGh9GVlAK1gKBHUA1zSKeCeJ806kMNrbKyt8uBaspyANNWsBbZLrUE8Asi4kty7JxDOYjjA1G6QRnACsYdTt5580itrSJGDa07B7jm0/BKMiQq412d4ECOsttr7R1UpSBpOjYqWfEgH1862OBwxe4WRQq+OgA8fJLe1S0X6MIaVCfxHJw37Wvso4VtoaTsAPkB/q1hxJEQbEdG6nmdUwzshWYzpDCy2yltxAJ0qHUE5rinEyMOy2iFeGB2ZUuJKSEOvSXEpXp1rGMAJA51pw8gfd6lI4UswhXIX2fdrotQT2shCG88w0lJ0j8z610cQwxmNtXkT4lI02pbuAlkawr7PYjr7xrNCbLjW/4BDsqXy72KGi92qG2xuouHGOnPrTNc6w0i+7NBS6VdUpZdRan478w4TjWMJHUjOxI228aubBtOBmBa0b/vci8slV5CVxIDjElQVJffQ6tOsKKQkK3URzUSvl4ZrqxkSShzB1QCOWdachSrPNfdpzDjybppypsezxkjmp5Yxt+ynJ9RSYkiVzYOPWPcPmckDKz92tq4AsxsvDkZlwAPuDtHf2jvXIdJ00rpTv07tysqhSstShBoQlfEVoZvVqfhPjZwbHHwnoaU21we3UaffNSOBWITLe+tSrPLRpulvGljPKQ0M+4PEc0+GR0rpRTtZ/qG9h+vJ3H4H3pCLyOqQYHMgeorpqvJT7Eppq8wlSHEtMoc1qUs4GwJ/EgVmxgccO8NFkj/KZtWrw1crcpve6wm1Z3wEnG9cB8U1/puI8VcK4pNeuKpkaeWbbJYejJbQdXZg5VjetmG9lxSx7UzSDZytK6Qg5KvxrrKj3lu6oV/CUPB0kbAnO48iMiuo6BnQ9CMhWXzVdm7WoWHj6zXB5MRcOVDedyQkHtEqOM9Ou3dXEn9n/AIdhd+3l65q0PtPLfdLHd1tmFdYriMai2SErPd3GssuEcxwEgod3xU7Sh/SXAcctTF4io1SbW724Tj42zstPqK2w7LnGMnJwo/A+BSlZoLSttXslvIUu8upahrHSMcKKvX3R/qmtjcT0pBk/2+0P+elfFQRQNb1tSIkC2WiPEdW0xGjNpQhS1BITpGM5NcuRglB28z8Uwy0SJXEXDTUhTQuRlOBKlqDO6UpSMkkjYD1pPwDmt2iCQm27VL4n+kBi52qRbrTbXIyJCdK33VAKKOoAGeY2511cP7NETw41lwVTnk5KqWm+TbQ063CU3hxQUrUnO42rXicFDiSDJuUNcW6K12+/JmwGXZsyIh46gtBKU4wo42Pga5EmCEUjmsaayrU7k+3e9cr1MhybPLbTKiKUUAjs1jKiCDirMPG9szHUavfdIPZVHODkY2IxjFd4ZKmgu8KI7MktxoyUlxewzslIHNR8BzNVzTNjYXv0H3XipAtXngmzovt5YU3lVotWzayMe0O9V+vP5VxsQ9zWlh7cmZ5N3D4e8q1ta7gtiCQAANsVQBQoIXtShFCF4QDzoQs0+lVptF2sDyUAOqkpSVjmRkGrcLrMP+KHbu9Zjcv+s5v+kuf0zXYw/wCizuHoFUdVHG3KrkKRChuTXtDSkJwnKluL0pSO8n+rc1TNM2Jtu8kAWpt8s/1T7N9qXC8gnC06FZB3OnmlO+N9891UYTGfiNrKq8fPj5JnM2UqOetbUq9QpSFpW2pSFpIUlSTuCDkEeOag5ijohMpTCbuhUyI0n2gDXKipTvnq4gdQeZA+E+dZI5HYYiKQ9XRp+B58DvTdrMLlEvl1hx1Ih3F9DS0kFsOakKGOWDmrnYWF56zRaXaNJzdoKLFBtdwtdxm+0PoAayR9m2UZOO7nj1rm4PEvxUskUrBTfM2rHt2QCCq7pkXSWhCi5KkufDrUXFE+GeVdQujgaXZNA3qvMnJTZTjcKIuBHWlx1zHtTyPgODs2k9QDuT1PhWeNjpniV4oDsg657z8OXNSerkEtrYlRnHM8udAFlSm67FKTaPbAlSnG1fatoUFYbIGFAAk7b5BrAMfGZ+iugRlrreY+SbYytKK3pEVCFPhrU3Y70tskLKWEZGx0lZyM9xwPlWaUXiYQf+XoEwNNJC3zhaHHhWGE3FbCEdik4HU43NcJhL7e7Uq05ZJvVihFCEUIXhoQs1+lY4u3D4/zkf0k1bhdZv6UO3d6zC473KZ/pDn9I12MOPyGf0j0Cqdqo9XKLC+47zkd9D7DhbdbJKFpOCk4IyPnSvYHtLXCxwRdZq4pnxnbQuathhEENJQ4ypQONCwNCiSCoqTlQ5AE58a4BgeyYRBxLr17wcxuABoHfSv2gW2q9eLS5A+2QSqOrBKVDC2CrcIcGTg4I866mFxgm6p7XkeJCqc3ZFpZWxQvpC1trS40tSFpOUrScFJ7waHNDhR0QpzlyalZ+soDUhZ5utrLK1eJ0jBPmKyjDOj/AEX7I4aj5+amwdQm144ohXWGxFesywlhQKMS9OMJxjITnGPyFYcL7Mmw8jpBLm7l9U7pQ4VXmk71zdVHXHjNtQ47nxtsDdY7lKO5H+MV0G4Zu0HvJc4aE7u4aBIXbhkoPStKVHqKBrSlPOH40aO/brjNldnrkqQ032JUnKcDKlZ905UMbHkDXNxskj2yQxtuhZN5+A35a/NO2hRK+rw6zGRoTJL92ZfI9qSlaXgBsrtFE7qOwwNhjxpcI1z3bWzUZHZyrw5eaH0NdUhx4V1FWihCnRd7HeR4R/8A7DWWX/2Yf+3op/aV+guHDmw28/5uj8q4UXZ8T6lXO1TKrFCKEIoQvDQhUn6QOGbnf5UB22ONIMbKsuE/FkY/KmhmbC9200kOFZIIulXlcFcTrUpSmrKSo5JMcZJ+VSJoQKDX/wB31R1uIXn6E8Tf5Gy/7un+7R08X8X/AN31RR4hfD/B/FDLK3ews6tIzpTGTk/hU9PBvDwO/wCqKPJVJxsB1V3t0dDMmKSZMRbefZ1DbWnP6ud/unvGK3tfkIJnWHaO4jh3+oSHiNVKttwGEiFkuE9miO4crmSXNi473oGeX9pqnEYY/wC4MuO5rRoG8Cpa4aj7K5PWli4THF295hhpx0sxkqzpfUgfaKSf1Ug99O3FvhjAlaXGrPEA9kHiUFtlK5ltmwglUqM4htfwOYyhfkobGtcWJhl7DgTw3+7VKWkaqKN60HLVKjpnkKhFheKUlIypQG+NzU0UKdAtU64LcREjla206ilR0k5GRjPPI5VnmxcMFGR1XkmDSU+hWtFtMN0RFzVuSUhTqUqCmEnASez366gc/wAkjxrmTYl04eza2QBpxrXPuqq4qwMqlwdfZgSXY1nKn335GG4ZYC22nAcZBPM5+EjGBz5Va2N8zQ/ECg0ZmyCQc92nPWzoluj1UQob789Vvt8eNdLm4ouSpD6daG/up8jzV1OwqXSdQPeSxgyaBke/5Ddqga5J1+iPE38y2f8A2Sao6eD+UiajyR+iPE38y2b/AGQo6eH+UiKPJc5XBvFMiG7FTbrawl3GvscIK8bgE+dNHicOyQSdckceagtcRWS1mwx3Itmhx3xhxtpKVDxAxWKPs+/1THVT6sUIoQihCKEIoQihCKELwgGoItCpPGfBy5r4u1kWI90aGdhs6O4+m1NHJ0QLHDajOo4cx99ynXvWXu29b8tSrcwqHc2F6nLfyUFDfUyeo+7zHTIroRzBjKlO0w6O5Hc7571Xs2clEXeZTypJkLK5DzBjpc2SWUk+9hIHM793M1c3BxNDQzQG648M+SNo3n3JncZkGdcIbKH2U2911CXNGtCg0nACXEnbPiKyQRzRxSPIO3ROdEWd7Tr4KS4EgJgWGhGkP3iLBjvtBwtgMBaUNFaUpKkpPvdcHOcZrL0jw9rcO5xBrfVmjdEjLnlScAVmkttdjezXN9yBEdTHCHkqU0dklxKSBvsNJOO410J2P2omh5F2NeRI81WKAJpPJ6HoUiUIiUwX1J0Q33I7bLasLCilKsknUkY1ED8a50JbKxpk64HaFknQi6y0O4Kxwrkojl8RDUhHasSnglbTz7TGFL0nU0oHONIJxjuFXtwLpATRaMiATkNzgeZG9QX7KgCddL07pjLU20yFFThcwGWzzStzbKR41q6DDYVvXFk7q1PEDcUu052imWO1ybg4u3cN5XqBRLuS0lPunmlA5hP4nwFVTyBpEmIH9LB6n7obkNF9la7wtw1C4cg9jFRlxWCt0j3ln/HSsL3SSv6SXM+nIJshkE9xUoRihCMUIXtCEUIRQhFCEUIRQhFCEUIRQheEA86EKv8AE/CVt4ib/hKOzkJ/i329lJPPn51EbnwuLojV6jce8INHVZzxBw3eLeD9ZwU3qMNhJYy3IA8Tvn1zWiKeMGmkxHgc2fTyUFp7/VVZECHJJFvuKAoHdiYnsVjwyMpP4V0DiJY66Vh72mx7sikIB0KhyYT9vWGn2SzqGoYIwod4I2Iq+KeOYbTDf35KCCNVyBIBAJAVsoA4z599W0DXJRyUyNaJMhoSiG2WV8pEhwIScHfc7n0rM/FxsJYLJG4Cz5aJtknNSocGEqR2UZL15lZH2UdJbaT+0r4lfIDxqmWaXZ2nERN55uPhoPPuUgDQZq82ngO43QNLv7qIkJB1IgRRpT5nx+Z8a5/4kNvoBmf3OzPgPvuT7PFaNbbdEtsVMaEwhppAwEpGKoa0Al28796km1Mp1CKEIoQihCKEIoQihCKEIoQihCKEIoQihCKEIoQvFDIOaKvIoSC+8L2a6pUuZBaU4B/GJGlXzFVW6BpdESPT3Jq2tVjqIzY+u7UcqjQkOSI5PxNrSQNj3EHcdcDrXRM7j0OI/c+geYPy3Kto1aoPD8NmdeosV8EtOLIUAcZABP8AVW7HSOgwz3s1FeZpK0W6la+AbTD4nuk2VeWu3LOlLTfJCEjOEgdw7q5uLe7DhkMRoGyTvJ42nb1sytZgW6Fb2ktwozTKRyCEgVkDBe0czxOaYncplOoRQhFCEUIRQhFCEUIRQhFCF//Z"
          alt="RNSIT Logo"
          className="logo"
        />
      
        <p>RNS Institute of Technology</p>
        <p>Channasandra, Bangalore - 560054</p>
        <p>https://www.msrit.edu/</p>
        <div className="notice-box">
          <h3>Notice Board</h3>
          <p>Welcome to the preview of the new mobile-friendly parent portal</p>
        </div>
      </div>

      <div className="right-panel">
        <div className="student-icon-placeholder">
          <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
            <circle cx="12" cy="7" r="4"></circle>
          </svg>
        </div>
        <h2>Login to Your Account</h2>
        <form className="login-form" onSubmit={handleLogin}>
          <label>Student ID</label>
          <input
            type="text"
            placeholder="Enter your Student ID"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <button type="submit" disabled={loading}>{loading ? 'Logging in…' : 'LOGIN'}</button>
          {error && <p className="error-message">{error}</p>}
        </form>
      </div>
    </div>
  );
   
};

export default StudentLogin;
